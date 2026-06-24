import { Module } from "@nestjs/common";
import { CatalogReads } from "./application/catalog-reads";
import { PrismaCatalogReads } from "./infrastructure/persistence/prisma-catalog-reads";

// Headless context: catalog owns session/hall/seat data and exposes only its
// CatalogReads port (no controller — the public /sessions read surface lives in the
// browse composition above). Acyclic: catalog never depends on browse or booking.
@Module({
  providers: [{ provide: CatalogReads, useClass: PrismaCatalogReads }],
  exports: [CatalogReads],
})
export class CatalogModule {}
