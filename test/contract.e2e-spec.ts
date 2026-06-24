import { readFileSync } from "node:fs";
import { join } from "node:path";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";

// Conformance to the contract frozen by #1: the live API must expose exactly the
// frozen routes (path + method) and exactly the frozen DTO shapes (schema names +
// property sets). The full surface is implemented, so this is exact equality in
// both directions. Runs under the SWC transform so decorator metadata is present (a
// plain tsx script can't boot the Nest app).
type Spec = {
  paths: Record<string, Record<string, unknown>>;
  components: { schemas: Record<string, { properties?: Record<string, unknown> }> };
};

function routes(spec: Spec): Set<string> {
  const out = new Set<string>();
  for (const [path, methods] of Object.entries(spec.paths)) {
    for (const method of Object.keys(methods)) out.add(`${method.toUpperCase()} ${path}`);
  }
  return out;
}

function schemaProps(spec: Spec): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [name, schema] of Object.entries(spec.components.schemas)) {
    out.set(name, Object.keys(schema.properties ?? {}).sort());
  }
  return out;
}

describe("API contract conformance (e2e)", () => {
  let app: INestApplication;
  let live: Spec;
  let frozen: Spec;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    const config = new DocumentBuilder().setTitle("Cinemafia API").setVersion("1.0").build();
    live = SwaggerModule.createDocument(app, config) as unknown as Spec;
    frozen = JSON.parse(readFileSync(join(__dirname, "..", "docs", "openapi.json"), "utf8")) as Spec;
  });

  afterAll(async () => {
    await app.close();
  });

  it("exposes exactly the frozen routes (path + method)", () => {
    expect([...routes(live)].sort()).toEqual([...routes(frozen)].sort());
  });

  it("exposes exactly the frozen response/request schemas", () => {
    expect([...schemaProps(live).keys()].sort()).toEqual([...schemaProps(frozen).keys()].sort());
  });

  it("matches the property set of every frozen schema", () => {
    const liveSchemas = schemaProps(live);
    for (const [name, props] of schemaProps(frozen)) {
      expect({ [name]: liveSchemas.get(name) }).toEqual({ [name]: props });
    }
  });
});
