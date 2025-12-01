// app/api/status/route.ts
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
    const backendUrl = `${process.env.BACKEND_API_URL}/status`;

    const response = await fetch(backendUrl, {
        method: "GET",
        headers: {
            [process.env.BACKEND_API_NAME!]: process.env.BACKEND_API_SECRET!,
        },
    });

    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
}
