import type { AddressInfo } from "node:net"
import express from "express"
import { beforeEach, describe, expect, it, vi } from "vitest"

/*
 * A document type that tracks expiry takes no document without its expiry date,
 * through the real routes and controllers of both merchant uploads: the
 * application's (/documents) and an operating merchant's (/account-documents).
 */
const application = { id: "app1", userId: "u1", countryId: "c1", merchantTypeId: "t1", status: "DRAFT" }
const type = (id: string, requiresExpiry: boolean) => ({ id, name: id, isRequired: true, requiresExpiry, merchantTypeConfigs: [] })
const create = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "d1", ...data }))
const docs = { create, findFirst: async () => null, findMany: async () => [] }

vi.mock("@repo/db", async (original) => ({
  ...(await original<typeof import("@repo/db")>()),
  prisma: {
    merchantUser       : { findUnique: async () => ({ id: "u1" }) },
    merchantApplication: { findFirst: async () => application },
    merchantAccount    : {
      findFirst : async () => ({ id: "m1" }),
      findUnique: async () => ({ id: "m1", status: "ACTIVE", countryId: "c1", merchantTypeId: "t1", userId: "u1", deletedAt: null }),
    },
    documentTypeConfig: { findMany: async () => [type("licence", true), type("letter", false)] },
    merchantDocument  : docs,
    $transaction      : async (work: unknown) =>
      Array.isArray(work)
        ? Promise.all(work)
        : (work as (tx: unknown) => unknown)({ $queryRaw: async () => [{ status: "DRAFT", submittedAt: null }], merchantDocument: docs }),
  },
}))
vi.mock("@/lib/r2", () => ({ R2Service: { deleteObject: vi.fn() } }))
vi.mock("@/lib/r2/ownedKeys", () => ({ assertOwnedKey: () => {}, merchantDocumentKeyPrefix: () => "" }))

const { default: documents } = await import("../routes/v1/merchant.documents.routes")
const { default: accountDocuments } = await import("../routes/v1/merchant.accountDocuments.routes")

async function upsert(path: string, body: Record<string, unknown>) {
  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => { Object.assign(req, { merchant: { user: { id: "u1" }, account: { id: "m1" }, state: "ACTIVE" } }); next() })
  app.use("/documents", documents)
  app.use("/account-documents", accountDocuments)
  app.use((err: { statusCode?: number; code?: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(err.statusCode ?? 500).json({ code: err.code })
  })
  const server = app.listen(0)
  try {
    const { port } = server.address() as AddressInfo
    const r = await fetch(`http://127.0.0.1:${port}/${path}/upsert`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ storageKey: "k", mimeType: "application/pdf", ...body }),
    })
    return { status: r.status, code: ((await r.json()) as { code?: string }).code }
  } finally { server.close() }
}

beforeEach(() => { create.mockClear() })

describe.each(["documents", "account-documents"])("POST /%s/upsert", (path) => {
  it("refuses a document without the expiry date its type requires", async () => {
    for (const expiryDate of [undefined, null, "", "soon"]) {
      expect(await upsert(path, { documentTypeId: "licence", expiryDate })).toEqual({ status: 400, code: "EXPIRY_REQUIRED" })
    }
    expect(create).not.toHaveBeenCalled()
  })

  it("stores the date it was given", async () => {
    expect((await upsert(path, { documentTypeId: "licence", expiryDate: "2030-01-01T00:00:00.000Z" })).status).toBe(201)
    expect(create.mock.calls[0]![0].data).toMatchObject({ documentTypeId: "licence", expiryDate: "2030-01-01T00:00:00.000Z" })
  })

  it("asks for none where the type has none", async () => {
    expect((await upsert(path, { documentTypeId: "letter" })).status).toBe(201)
  })
})
