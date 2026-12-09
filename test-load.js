import http from "k6/http"
import { check, sleep } from "k6"

const BASE_URL = "http://localhost:3030"

export const options = {
    stages: [
        { duration: "15s", target: 50 },
        { duration: "30s", target: 50 },
        { duration: "15s", target: 0 },
    ],
    thresholds: {
        http_req_duration: ["p(95)<250"],
        http_req_failed: ["rate<0.02"],
    },
}

export default function () {
    const res = http.get(`${BASE_URL}/games`)

    check(res, {
        "status is 200": (r) => r.status === 200,
        "catalog is not empty": (r) => r.json().length > 0,
    })

    sleep(0.5)
}
