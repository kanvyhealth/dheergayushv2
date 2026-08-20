import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import type {
  Franchise as FranchiseDto,
  FranchiseFacets,
  FranchiseInput,
  FranchiseList,
  FranchiseStatus,
} from '@dheergayush/contracts';

import { AppException, ErrorCode } from '../../common/errors';
import { AuditService } from '../audit/audit.module';
import { Franchise, type FranchiseDocument } from './franchise.schema';

const MAX_PAGE_SIZE = 100;

/**
 * Franchise administration.
 *
 * A directory, and nothing more in this phase — see the note on the schema. Every
 * mutation is audited (spec P7), which is the same standard applied to products and
 * settings: an admin screen that changes business data leaves a trail.
 */
@Injectable()
export class FranchisesService {
  constructor(
    @InjectModel(Franchise.name) private readonly franchises: Model<Franchise>,
    private readonly audit: AuditService,
  ) {}

  async list(query: {
    page?: number;
    limit?: number;
    q?: string;
    state?: string;
    district?: string;
    status?: FranchiseStatus;
  }): Promise<FranchiseList> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, query.limit ?? 20));

    const filter: FilterQuery<Franchise> = {};

    if (query.status) filter['status'] = query.status;

    // Case-insensitive exact match on the region filters: an admin picks these from a
    // facet list, and "Kerala" must find a row stored as "kerala". Anchored and
    // escaped, so a value cannot smuggle in a pattern.
    if (query.state) filter['state'] = exact(query.state);
    if (query.district) filter['district'] = exact(query.district);

    if (query.q) {
      const pattern = new RegExp(escapeRegExp(query.q), 'i');
      filter['$or'] = [
        { name: pattern },
        { code: pattern },
        { city: pattern },
        { contactPerson: pattern },
      ];
    }

    const [total, rows] = await Promise.all([
      this.franchises.countDocuments(filter),
      this.franchises
        .find(filter)
        .sort({ state: 1, district: 1, name: 1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    return { data: rows.map(toDto), meta: { page, limit, total } };
  }

  /**
   * The states and districts actually present.
   *
   * Derived from the data rather than a fixed list, so a filter can never offer a
   * region with nothing behind it — the same reasoning as the catalogue's brand facets.
   */
  async facets(): Promise<FranchiseFacets> {
    const [states, districts] = await Promise.all([
      this.franchises.distinct('state'),
      this.franchises.distinct('district'),
    ]);

    return {
      states: states.filter(Boolean).sort(),
      districts: districts.filter(Boolean).sort(),
    };
  }

  async get(franchiseId: string): Promise<FranchiseDto> {
    return toDto(await this.requireById(franchiseId));
  }

  async create(input: FranchiseInput, adminId: Types.ObjectId): Promise<FranchiseDto> {
    try {
      const created = await this.franchises.create({
        ...normalise(input),
        createdByUserId: adminId,
      });

      await this.audit.record({
        actorId: adminId,
        actorRole: 'admin',
        action: 'franchise.created',
        entityType: 'franchise',
        entityId: created._id,
        after: { name: created.name, state: created.state, district: created.district },
      });

      return toDto(created);
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'A franchise with that code already exists.',
          409,
        );
      }
      throw error;
    }
  }

  async update(
    franchiseId: string,
    input: FranchiseInput,
    adminId: Types.ObjectId,
  ): Promise<FranchiseDto> {
    const franchise = await this.requireById(franchiseId);

    // Read first, so the audit row has a real before. A status flip and a contact
    // change are the two edits somebody will need to reconstruct months later.
    const before = {
      name: franchise.name,
      status: franchise.status,
      contactPhone: franchise.contactPhone,
    };

    Object.assign(franchise, normalise(input));

    try {
      await franchise.save();
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'A franchise with that code already exists.',
          409,
        );
      }
      throw error;
    }

    await this.audit.record({
      actorId: adminId,
      actorRole: 'admin',
      action: 'franchise.updated',
      entityType: 'franchise',
      entityId: franchise._id,
      before,
      after: {
        name: franchise.name,
        status: franchise.status,
        contactPhone: franchise.contactPhone,
      },
    });

    return toDto(franchise);
  }

  private async requireById(franchiseId: string): Promise<FranchiseDocument> {
    if (!Types.ObjectId.isValid(franchiseId)) {
      throw new AppException(ErrorCode.NOT_FOUND, 'No such franchise.', 404);
    }

    const franchise = await this.franchises.findById(franchiseId);
    if (!franchise) throw new AppException(ErrorCode.NOT_FOUND, 'No such franchise.', 404);

    return franchise;
  }
}

// ------------------------------------------------------------------ helpers --

/**
 * Trims and defaults the writable fields.
 *
 * Listed explicitly rather than spread, so a field added to `FranchiseInput` cannot
 * reach the document without somebody deciding it should — the same rule the product
 * form follows, and the reason `stock` can never be set from one.
 */
function normalise(input: FranchiseInput): Record<string, unknown> {
  const text = (value: string | undefined): string | null => value?.trim() || null;

  return {
    name: input.name.trim(),
    code: text(input.code),
    state: input.state.trim(),
    district: input.district.trim(),
    addressLine1: text(input.addressLine1),
    addressLine2: text(input.addressLine2),
    city: text(input.city),
    pincode: text(input.pincode),
    contactPerson: text(input.contactPerson),
    contactPhone: text(input.contactPhone),
    contactEmail: text(input.contactEmail)?.toLowerCase() ?? null,
    registrationNumber: text(input.registrationNumber),
    notes: text(input.notes),
    status: input.status ?? 'active',
  };
}

function toDto(record: FranchiseDocument): FranchiseDto {
  return {
    id: record._id.toString(),
    name: record.name,
    code: record.code,
    state: record.state,
    district: record.district,
    addressLine1: record.addressLine1,
    addressLine2: record.addressLine2,
    city: record.city,
    pincode: record.pincode,
    contactPerson: record.contactPerson,
    contactPhone: record.contactPhone,
    contactEmail: record.contactEmail,
    registrationNumber: record.registrationNumber,
    notes: record.notes,
    status: record.status,
    createdAt: (record.get('createdAt') as Date).toISOString(),
  };
}

function exact(value: string): RegExp {
  return new RegExp(`^${escapeRegExp(value.trim())}$`, 'i');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}
