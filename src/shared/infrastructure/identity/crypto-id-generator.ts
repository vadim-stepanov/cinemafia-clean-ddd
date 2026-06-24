import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { IdGenerator } from "../../domain/id-generator";

// Adapter: mints ids with the native crypto UUID generator (no dependency).
@Injectable()
export class CryptoIdGenerator extends IdGenerator {
  next(): string {
    return randomUUID();
  }
}
