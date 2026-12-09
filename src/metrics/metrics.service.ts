import { Injectable } from "@nestjs/common"
import { Registry, collectDefaultMetrics } from "prom-client"

@Injectable()
export class MetricsService {
    private readonly registry = new Registry()

    constructor() {
        this.registry.setDefaultLabels({ app: "boonese-gamestore" })
        collectDefaultMetrics({ register: this.registry })
    }

    getContentType() {
        return this.registry.contentType
    }

    async getMetrics() {
        return this.registry.metrics()
    }
}
