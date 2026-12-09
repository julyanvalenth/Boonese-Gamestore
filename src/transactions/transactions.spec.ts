import { Test } from "@nestjs/testing"
import { INestApplication } from "@nestjs/common"
import request from "supertest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { AppModule } from "../app.module"
import { SqliteService } from "../database/sqlite.service"

describe("Transactions - POST /transactions/purchase", () => {
    let app: INestApplication
    let db: SqliteService
    let tempDir: string

    async function purchase(userId: number, gameId: number) {
        return request(app.getHttpServer())
            .post("/transactions/purchase")
            .send({ userId, gameId })
    }

    async function countTransactions(gameId: number) {
        const row = await db.get<any>("SELECT COUNT(*) as count FROM transactions WHERE game_id = ?", [gameId])
        return row.count
    }

    beforeAll(async () => {
        // separate sqlite file so the real boonese-gamestore.sqlite is not touched
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "boonese-test-"))
        jest.spyOn(process, "cwd").mockReturnValue(tempDir)

        const moduleRef = await Test.createTestingModule({
            imports: [AppModule],
        }).compile()

        app = moduleRef.createNestApplication()
        await app.init()
        db = app.get(SqliteService)
    })

    afterAll(async () => {
        await app.close()
        jest.restoreAllMocks()
        fs.rmSync(tempDir, { recursive: true, force: true })
    })

    describe("Successful Purchase Workflow", () => {
        test("valid purchase should return 201 with key code and mark the key as SOLD", async () => {
            const keyBefore = await db.get<any>(
                "SELECT * FROM game_keys WHERE game_id = ? AND status = ? LIMIT 1",
                [1, "AVAILABLE"]
            )

            const res = await purchase(2, 1)

            expect(res.status).toBe(201)
            expect(res.body.transactionId).toEqual(expect.any(Number))
            expect(res.body.game).toBe("Grand Theft Auto VI")
            expect(res.body.key).toBeDefined()
            expect(res.body.key).toBe(keyBefore.key_code)

            const soldKey = await db.get<any>("SELECT * FROM game_keys WHERE key_code = ?", [res.body.key])
            expect(soldKey.status).toBe("SOLD")

            const transaction = await db.get<any>("SELECT * FROM transactions WHERE id = ?", [res.body.transactionId])
            expect(transaction).toMatchObject({
                user_id: 2,
                game_id: 1,
                game_key_id: soldKey.id,
                price: 799000,
            })
        })

        test("available stock should go down by one after a purchase", async () => {
            const gameBefore = await request(app.getHttpServer()).get("/games/3")

            const res = await purchase(3, 3)
            expect(res.status).toBe(201)

            const gameAfter = await request(app.getHttpServer()).get("/games/3")
            expect(gameAfter.body.availableStock).toBe(gameBefore.body.availableStock - 1)
        })
    })

    describe("Out of Stock Validation", () => {
        test("purchase for a game with no AVAILABLE key should return 400 and not create a transaction", async () => {
            for (let i = 0; i < 3; i++){
                const res = await purchase(2, 2)
                expect(res.status).toBe(201)
            }

            const available = await db.get<any>(
                "SELECT COUNT(*) as count FROM game_keys WHERE game_id = ? AND status = ?",
                [2, "AVAILABLE"]
            )
            expect(available.count).toBe(0)

            const txBefore = await countTransactions(2)

            const res = await purchase(3, 2)

            expect(res.status).toBe(400)
            expect(res.body.message).toBe("No available game keys remaining for this game")

            const txAfter = await countTransactions(2)
            expect(txAfter).toBe(txBefore)
        })
    })
})
