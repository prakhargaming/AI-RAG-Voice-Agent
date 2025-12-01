// app/api/car/route.ts
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
    const backendUrl = `${process.env.BACKEND_API_URL}/car`;

    const body = await req.text();

    const response = await fetch(backendUrl, {
        method: "POST",
        headers: {
            [process.env.BACKEND_API_NAME!]: process.env.BACKEND_API_SECRET!,
            "Content-Type": "application/json",
        },
        body,
    });

    const data = await response.json();
    return NextResponse.json(data, { status: response.status });
}
