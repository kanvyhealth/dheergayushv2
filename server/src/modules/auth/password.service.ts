import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

/** Minimum length enforced at the contract layer; repeated here as a guard. */
export const PASSWORD_MIN_LENGTH = 8;

const BCRYPT_ROUNDS = 12;

@Injectable()
export class PasswordService {
  async hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, BCRYPT_ROUNDS);
  }

  async verify(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }
}
