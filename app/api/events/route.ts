import { NextResponse } from "next/server";

export const runtime = "nodejs";

type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  time: string;
  location: string;
  color: "blue" | "purple" | "orange" | "teal" | "pink";
};

const COLORS = new Set(["blue", "purple", "orange", "teal", "pink"]);

function getAppsScriptUrl() {
  const url = process.env.GOOGLE_APPS_SCRIPT_URL;
  if (!url) {
    return NextResponse.json(
      { error: "Chưa cấu hình GOOGLE_APPS_SCRIPT_URL trên máy chủ." },
      { status: 503 },
    );
  }
  return url;
}

function isCalendarEvent(value: unknown): value is CalendarEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as Record<string, unknown>;
  return (
    typeof event.id === "string" &&
    typeof event.title === "string" &&
    typeof event.start === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(event.start) &&
    typeof event.end === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(event.end) &&
    typeof event.time === "string" &&
    typeof event.location === "string" &&
    typeof event.color === "string" &&
    COLORS.has(event.color)
  );
}

async function readAppsScriptResponse(response: Response) {
  if (!response.ok) {
    throw new Error(`Google Apps Script trả về HTTP ${response.status}.`);
  }
  const result: unknown = await response.json();
  if (
    !result ||
    typeof result !== "object" ||
    !("ok" in result) ||
    result.ok !== true
  ) {
    const message =
      result && typeof result === "object" && "error" in result
        ? String(result.error)
        : "Phản hồi không hợp lệ từ Google Apps Script.";
    throw new Error(message);
  }
  return result;
}

export async function GET() {
  const url = getAppsScriptUrl();
  if (typeof url !== "string") return url;

  try {
    const endpoint = new URL(url);
    endpoint.searchParams.set(
      "token",
      process.env.GOOGLE_APPS_SCRIPT_TOKEN ?? "",
    );
    const response = await fetch(endpoint, { cache: "no-store" });
    const result = await readAppsScriptResponse(response);
    const events =
      "events" in result && Array.isArray(result.events) ? result.events : null;
    if (!events || !events.every(isCalendarEvent)) {
      throw new Error("Dữ liệu sự kiện trả về từ Google Apps Script không hợp lệ.");
    }
    return NextResponse.json({ events }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Không đọc được dữ liệu từ Google Apps Script:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Không đọc được dữ liệu từ Google Apps Script.",
      },
      { status: 502 },
    );
  }
}

export async function POST(request: Request) {
  const url = getAppsScriptUrl();
  if (typeof url !== "string") return url;

  let body: { events?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Nội dung yêu cầu không phải JSON hợp lệ." }, { status: 400 });
  }

  if (!Array.isArray(body.events) || !body.events.every(isCalendarEvent)) {
    return NextResponse.json({ error: "Danh sách sự kiện không hợp lệ." }, { status: 400 });
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        token: process.env.GOOGLE_APPS_SCRIPT_TOKEN ?? "",
        events: body.events,
      }),
      cache: "no-store",
    });
    const result = await readAppsScriptResponse(response);
    if (!("events" in result) || !Array.isArray(result.events) || !result.events.every(isCalendarEvent)) {
      throw new Error("Google Apps Script không xác nhận danh sách sự kiện.");
    }
    return NextResponse.json({ events: result.events }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Không lưu được dữ liệu vào Google Apps Script:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Không lưu được dữ liệu vào Google Apps Script.",
      },
      { status: 502 },
    );
  }
}
