import { Test } from "@nestjs/testing"
import { INestApplication, NotFoundException } from "@nestjs/common"
import request from "supertest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { AppModule } from "../app.module"
import { SqliteService } from "../database/sqlite.service"
import { GamesService } from "./games.service"

describe("Games - Not Found Game", () => {
    let app: INestApplication
    let db: SqliteService
    let gamesService: GamesService
    let tempDir: string

    const MISSING_ID = 9999

    beforeAll(async () => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "boonese-test-"))
        jest.spyOn(process, "cwd").mockReturnValue(tempDir)

        const moduleRef = await Test.createTestingModule({
            imports: [AppModule],
        }).compile()

        app = moduleRef.createNestApplication()
        await app.init()
        db = app.get(SqliteService)
        gamesService = app.get(GamesService)
    })

    afterAll(async () => {
        await app.close()
        jest.restoreAllMocks()
        fs.rmSync(tempDir, { recursive: true, force: true })
    })

    test("GET /games/:id for a missing game should return 404", async () => {
        const res = await request(app.getHttpServer()).get(`/games/${MISSING_ID}`)

        expect(res.status).toBe(404)
        expect(res.body.message).toBe(`Game with ID ${MISSING_ID} not found`)
    })

    test("findOne query for a missing game should throw NotFoundException", async () => {
        await expect(gamesService.findOne(MISSING_ID)).rejects.toThrow(NotFoundException)
        await expect(gamesService.findOne(MISSING_ID)).rejects.toThrow(`Game with ID ${MISSING_ID} not found`)
    })

    test("purchase for a missing game should return 404 and not create a transaction", async () => {
        const txBefore = await db.get<any>("SELECT COUNT(*) as count FROM transactions")

        const res = await request(app.getHttpServer())
            .post("/transactions/purchase")
            .send({ userId: 2, gameId: MISSING_ID })

        expect(res.status).toBe(404)
        expect(res.body.message).toBe(`Game with ID ${MISSING_ID} not found`)

        const txAfter = await db.get<any>("SELECT COUNT(*) as count FROM transactions")
        expect(txAfter.count).toBe(txBefore.count)
    })
})
