import { describe, expect, it } from 'vitest';

import {
  CLIENT_EVENTS,
  CONSULTATION_STATUS_VALUES,
  ConsultationStatus,
  ORDER_STATUS_VALUES,
  PAYMENT_STATUS_VALUES,
  PRODUCT_CATEGORY_VALUES,
  SERVER_EVENTS,
  SOCKET_NAMESPACE,
  USER_ROLE_VALUES,
} from './generated/models';
import {
  consultationStatusSchema,
  createConsultationRequestSchema,
  createReviewRequestSchema,
  objectIdSchema,
  paiseSchema,
  productInputSchema,
} from './generated/schemas';

/**
 * These assert the contract itself, not an implementation. They exist because the
 * five shared enums and the money type are the things every other phase builds on —
 * a silent change to any of them is a cross-platform break, and the generated code
 * would happily compile either way.
 */
describe('shared enums', () => {
  it('ConsultationStatus carries exactly the states in docs/data-model.md', () => {
    expect(CONSULTATION_STATUS_VALUES).toEqual([
      'created',
      'awaiting_payment',
      'ringing',
      'accepted',
      'in_call',
      'completed',
      'rejected',
      'timeout',
      'cancelled',
      'failed',
      'refunded',
    ]);
  });

  it('OrderStatus carries exactly the states in docs/data-model.md', () => {
    expect(ORDER_STATUS_VALUES).toEqual([
      'pending_payment',
      'confirmed',
      'packed',
      'shipped',
      'out_for_delivery',
      'delivered',
      'cancelled',
      'returned',
      'refunded',
    ]);
  });

  it('PaymentStatus, UserRole and ProductCategory match the data model', () => {
    expect(PAYMENT_STATUS_VALUES).toEqual([
      'created',
      'captured',
      'failed',
      'refunded',
      'partially_refunded',
    ]);
    expect(USER_ROLE_VALUES).toEqual(['patient', 'doctor', 'admin']);
    expect(PRODUCT_CATEGORY_VALUES).toEqual([
      'classical',
      'patent',
      'rasaushadha',
      'organic',
      'wellness',
    ]);
  });

  it('exposes members under identifier-safe names that keep the wire value', () => {
    expect(ConsultationStatus.awaitingPayment).toBe('awaiting_payment');
    expect(ConsultationStatus.inCall).toBe('in_call');
  });

  it('rejects a status the contract does not define', () => {
    // A client that silently accepted an unknown status would render a cancelled
    // consultation as whatever its default branch happened to be.
    expect(consultationStatusSchema.safeParse('in_progress').success).toBe(false);
    expect(consultationStatusSchema.safeParse('in_call').success).toBe(true);
  });
});

describe('money', () => {
  it('accepts paise as a non-negative integer', () => {
    expect(paiseSchema.safeParse(49_900).success).toBe(true);
    expect(paiseSchema.safeParse(0).success).toBe(true);
  });

  it('rejects floats and negatives', () => {
    // Rule 5: no floats anywhere in the money path. ₹499.00 is 49900, never 499.0.
    expect(paiseSchema.safeParse(499.5).success).toBe(false);
    expect(paiseSchema.safeParse(-1).success).toBe(false);
  });
});

describe('ObjectId', () => {
  it('accepts a 24-character hex id', () => {
    expect(objectIdSchema.safeParse('507f1f77bcf86cd799439011').success).toBe(true);
  });

  it('rejects anything else', () => {
    expect(objectIdSchema.safeParse('507f1f77bcf86cd79943901').success).toBe(false);
    expect(objectIdSchema.safeParse('507F1F77BCF86CD799439011').success).toBe(false);
    expect(objectIdSchema.safeParse('../../etc/passwd').success).toBe(false);
  });
});

describe('generated DTO schemas', () => {
  it('validates a well-formed consultation request', () => {
    const result = createConsultationRequestSchema.safeParse({
      doctorId: '507f1f77bcf86cd799439011',
      symptoms: 'Persistent acidity and disturbed sleep for three weeks.',
      useFollowUpPlan: false,
    });

    expect(result.success).toBe(true);
  });

  it('rejects a consultation request with no symptoms', () => {
    expect(
      createConsultationRequestSchema.safeParse({
        doctorId: '507f1f77bcf86cd799439011',
        symptoms: '',
      }).success,
    ).toBe(false);
  });

  it('rejects a consultation request whose doctorId is not an ObjectId', () => {
    expect(
      createConsultationRequestSchema.safeParse({ doctorId: 'dr-anjali', symptoms: 'x' }).success,
    ).toBe(false);
  });

  it('bounds a review rating to 1..5', () => {
    expect(createReviewRequestSchema.safeParse({ rating: 5 }).success).toBe(true);
    expect(createReviewRequestSchema.safeParse({ rating: 0 }).success).toBe(false);
    expect(createReviewRequestSchema.safeParse({ rating: 6 }).success).toBe(false);
  });

  it('restricts GST to the three legal rates', () => {
    const base = {
      name: 'Triphala Churna',
      brand: 'Kottakkal',
      category: 'classical',
      sku: 'KTK-TRI-100',
      form: 'churna',
      mrp: 22_000,
      price: 19_800,
    };

    expect(productInputSchema.safeParse({ ...base, gstRate: 12 }).success).toBe(true);
    expect(productInputSchema.safeParse({ ...base, gstRate: 9 }).success).toBe(false);
  });
});

describe('socket events', () => {
  it('exposes the namespace and the event names as constants', () => {
    expect(SOCKET_NAMESPACE).toBe('/rt');
    expect(SERVER_EVENTS.CONSULTATION_RING).toBe('consultation:ring');
    expect(CLIENT_EVENTS.CONSULTATION_WATCH).toBe('consultation:watch');
  });

  it('has no client -> server event that mutates state', () => {
    // CLAUDE.md rule 3. Accepting a consultation is a REST call; if an `accept`
    // event ever appears here, the state machine has two doors into it.
    const mutating = Object.values(CLIENT_EVENTS).filter((event) =>
      /accept|reject|cancel|complete|create|update|delete/i.test(event),
    );

    expect(mutating).toEqual([]);
  });
});
