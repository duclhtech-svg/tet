"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { convertSolar2Lunar } from "@/lib/lunar";

type EventColor = "blue" | "purple" | "orange" | "teal" | "pink";

type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  time: string;
  location: string;
  color: EventColor;
};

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
    ["blue", "purple", "orange", "teal", "pink"].includes(String(event.color))
  );
}

const STORAGE_KEY = "tet_calendar_events_v1";

const OFFICIAL_HOLIDAYS: Record<string, string> = {
  "2027-02-04": "Nghỉ Tết ÂL",
  "2027-02-05": "Nghỉ Tết ÂL",
  "2027-02-06": "Nghỉ Tết ÂL",
  "2027-02-07": "Nghỉ Tết ÂL",
  "2027-02-08": "Nghỉ Tết ÂL",
  "2027-02-09": "Nghỉ bù",
  "2027-02-10": "Nghỉ bù",
  "2027-01-01": "Tết Dương lịch",
};

const DEFAULT_EVENTS: CalendarEvent[] = [
  { id: "ev-1", title: "Lên xe về quê", start: "2027-02-02", end: "2027-02-02", time: "19:00", location: "Bến xe", color: "orange" },
  { id: "ev-2", title: "Về Nghệ An", start: "2027-02-03", end: "2027-02-08", time: "", location: "Quê nội", color: "blue" },
  { id: "ev-3", title: "Đi chơi Tết", start: "2027-02-09", end: "2027-02-10", time: "", location: "Vợ qua nhà 2 ngày", color: "purple" },
  { id: "ev-4", title: "Thăm nhà vợ", start: "2027-02-11", end: "2027-02-13", time: "", location: "Nhà ngoại", color: "teal" },
];

const COLOR_STYLES: Record<EventColor, { bg: string; text: string; softBg: string; softText: string; border: string }> = {
  blue: { bg: "bg-blue-600", text: "text-white", softBg: "bg-blue-50", softText: "text-blue-700", border: "border-blue-200" },
  purple: { bg: "bg-purple-600", text: "text-white", softBg: "bg-purple-50", softText: "text-purple-700", border: "border-purple-200" },
  orange: { bg: "bg-orange-500", text: "text-white", softBg: "bg-orange-50", softText: "text-orange-700", border: "border-orange-200" },
  teal: { bg: "bg-teal-600", text: "text-white", softBg: "bg-teal-50", softText: "text-teal-700", border: "border-teal-200" },
  pink: { bg: "bg-pink-600", text: "text-white", softBg: "bg-pink-50", softText: "text-pink-700", border: "border-pink-200" },
};

const COLORS: EventColor[] = ["blue", "purple", "orange", "teal", "pink"];
const CAN = ["Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý"];
const CHI = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"];
const LUNAR_MONTH_NAMES = ["", "Giêng", "Hai", "Ba", "Tư", "Năm", "Sáu", "Bảy", "Tám", "Chín", "Mười", "Một", "Chạp"];

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function toISO(year: number, month: number, day: number) {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

function formatShortDate(iso: string) {
  const [, month, day] = iso.split("-");
  return `${day}/${month}`;
}

function getCanChiYear(year: number) {
  return `${CAN[(year + 6) % 10]} ${CHI[(year + 8) % 12]}`;
}

export default function Home() {
  const [currentYear, setCurrentYear] = useState(2027);
  const [currentMonth, setCurrentMonth] = useState(1);
  const [showEvents, setShowEvents] = useState(true);
  const [showHolidays, setShowHolidays] = useState(true);
  const [showLunar, setShowLunar] = useState(true);
  const [events, setEvents] = useState<CalendarEvent[]>(DEFAULT_EVENTS);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [selectedColor, setSelectedColor] = useState<EventColor>("blue");
  const [formTitle, setFormTitle] = useState("");
  const [formStart, setFormStart] = useState("");
  const [formEnd, setFormEnd] = useState("");
  const [formTime, setFormTime] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [toast, setToast] = useState("");
  const [toastError, setToastError] = useState(false);
  const [syncStatus, setSyncStatus] = useState<"loading" | "connected" | "error">("loading");
  const [isSaving, setIsSaving] = useState(false);

  const showToast = useCallback((message: string, error = false) => {
    setToastError(error);
    setToast(message);
    window.setTimeout(() => setToast(""), 2400);
  }, []);

  const cacheEvents = useCallback((items: CalendarEvent[]) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (error) {
      console.warn("Không lưu được localStorage:", error);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadEvents() {
      let cachedEvents = DEFAULT_EVENTS;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.every(isCalendarEvent)) {
            cachedEvents = parsed;
          }
        }
      } catch (error) {
        console.warn("Không đọc được localStorage:", error);
      }

      if (!cancelled) setEvents(cachedEvents);

      try {
        const response = await fetch("/api/events", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok || !Array.isArray(result.events)) {
          throw new Error(result.error || "Không tải được lịch trình từ Google Sheets.");
        }

        let remoteEvents: CalendarEvent[] = result.events;
        if (remoteEvents.length === 0 && cachedEvents.length > 0) {
          const seedResponse = await fetch("/api/events", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ events: cachedEvents }),
          });
          const seedResult = await seedResponse.json();
          if (!seedResponse.ok || !Array.isArray(seedResult.events)) {
            throw new Error(seedResult.error || "Không thể khởi tạo dữ liệu trên Google Sheets.");
          }
          remoteEvents = seedResult.events;
        }

        if (cancelled) return;
        setEvents(remoteEvents);
        cacheEvents(remoteEvents);
        setSyncStatus("connected");
      } catch (error) {
        console.warn("Không đồng bộ được với Google Apps Script:", error);
        if (!cancelled) {
          setSyncStatus("error");
          showToast("Không kết nối được Google Sheets. Đang dùng dữ liệu trên thiết bị.", true);
        }
      }
    }

    void loadEvents();
    return () => {
      cancelled = true;
    };
  }, [cacheEvents, showToast]);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setModalOpen(false);
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, []);

  async function saveEvents(nextEvents: CalendarEvent[]) {
    setEvents(nextEvents);
    cacheEvents(nextEvents);

    setIsSaving(true);
    try {
      const response = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ events: nextEvents }),
      });
      const result = await response.json();
      if (!response.ok || !Array.isArray(result.events)) {
        throw new Error(result.error || "Không lưu được lịch trình lên Google Sheets.");
      }
      setEvents(result.events);
      cacheEvents(result.events);
      setSyncStatus("connected");
      return true;
    } catch (error) {
      console.error("Không đồng bộ được lịch trình lên Google Apps Script:", error);
      setSyncStatus("error");
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  function openNew(iso: string) {
    if (isSaving || syncStatus === "loading") return;
    setEditingId("");
    setFormTitle("");
    setFormStart(iso);
    setFormEnd(iso);
    setFormTime("");
    setFormLocation("");
    setSelectedColor("blue");
    setModalOpen(true);
  }

  function openEdit(event: CalendarEvent) {
    if (isSaving || syncStatus === "loading") return;
    setEditingId(event.id);
    setFormTitle(event.title);
    setFormStart(event.start);
    setFormEnd(event.end);
    setFormTime(event.time);
    setFormLocation(event.location);
    setSelectedColor(event.color);
    setModalOpen(true);
  }

  async function submitEvent(event: FormEvent) {
    event.preventDefault();
    if (isSaving || !formTitle.trim() || !formStart || !formEnd) return;

    let start = formStart;
    let end = formEnd;
    if (end < start) [start, end] = [end, start];

    if (editingId) {
      const next = events.map((item) =>
        item.id === editingId
          ? { ...item, title: formTitle.trim(), start, end, time: formTime, location: formLocation.trim(), color: selectedColor }
          : item,
      );
      const saved = await saveEvents(next);
      showToast(saved ? "Đã cập nhật lịch trình" : "Đã lưu trên thiết bị, chưa đồng bộ Google Sheets", !saved);
    } else {
      const saved = await saveEvents([
        ...events,
        { id: `ev-${Date.now()}`, title: formTitle.trim(), start, end, time: formTime, location: formLocation.trim(), color: selectedColor },
      ]);
      showToast(saved ? "Đã thêm lịch trình mới" : "Đã lưu trên thiết bị, chưa đồng bộ Google Sheets", !saved);
    }
    setModalOpen(false);
  }

  async function deleteEvent() {
    if (!editingId || isSaving) return;
    const saved = await saveEvents(events.filter((event) => event.id !== editingId));
    setModalOpen(false);
    showToast(saved ? "Đã xóa lịch trình" : "Đã xóa trên thiết bị, chưa đồng bộ Google Sheets", !saved);
  }

  function changeMonth(delta: number) {
    const date = new Date(currentYear, currentMonth + delta, 1);
    setCurrentYear(date.getFullYear());
    setCurrentMonth(date.getMonth());
  }

  const calendarCells = useMemo(() => {
    const firstDay = new Date(currentYear, currentMonth, 1);
    const startDayIndex = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const totalCells = Math.ceil((startDayIndex + daysInMonth) / 7) * 7;
    return Array.from({ length: totalCells }, (_, index) =>
      new Date(currentYear, currentMonth, 1 - startDayIndex + index),
    );
  }, [currentYear, currentMonth]);

  const firstDayLunar = convertSolar2Lunar(1, currentMonth + 1, currentYear);
  const lastDay = new Date(currentYear, currentMonth + 1, 0).getDate();
  const lastDayLunar = convertSolar2Lunar(lastDay, currentMonth + 1, currentYear);
  const firstLabel = `Tháng ${LUNAR_MONTH_NAMES[firstDayLunar.month]} (${getCanChiYear(firstDayLunar.year)})`;
  const lastLabel = `Tháng ${LUNAR_MONTH_NAMES[lastDayLunar.month]} (${getCanChiYear(lastDayLunar.year)})`;
  const lunarSubtitle =
    firstDayLunar.month === lastDayLunar.month && firstDayLunar.year === lastDayLunar.year
      ? firstLabel
      : `${firstLabel} – ${lastLabel}`;

  const monthStart = toISO(currentYear, currentMonth, 1);
  const monthEnd = toISO(currentYear, currentMonth, lastDay);
  const monthEvents = events
    .filter((event) => !(event.end < monthStart || event.start > monthEnd))
    .sort((a, b) => a.start.localeCompare(b.start));

  const today = new Date();
  const todayISO = toISO(today.getFullYear(), today.getMonth(), today.getDate());

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
      <header className="mb-5 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-start">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-red-600 to-rose-700 text-white shadow-md shadow-red-600/20 sm:h-11 sm:w-11">
                <svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <div>
                <h1 className="text-xl font-extrabold uppercase tracking-tight text-slate-900 sm:text-2xl lg:text-3xl">
                  THÁNG {currentMonth + 1} NĂM {currentYear}
                </h1>
                <p className="text-xs font-medium text-slate-500 sm:text-sm">{lunarSubtitle}</p>
              </div>
            </div>
            <div className="flex items-center gap-1 rounded-2xl bg-slate-100 p-1">
              <button onClick={() => changeMonth(-1)} title="Tháng trước" className="rounded-xl p-2 text-slate-600 transition hover:bg-white hover:text-slate-900 hover:shadow-sm active:scale-95">
                <span aria-hidden="true">‹</span>
              </button>
              <button onClick={() => changeMonth(1)} title="Tháng sau" className="rounded-xl p-2 text-slate-600 transition hover:bg-white hover:text-slate-900 hover:shadow-sm active:scale-95">
                <span aria-hidden="true">›</span>
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              title={syncStatus === "connected" ? "Đồng bộ với Google Sheets" : "Chưa đồng bộ với Google Sheets"}
              className={`rounded-full px-3 py-2 text-xs font-semibold ${
                syncStatus === "connected" && !isSaving
                  ? "bg-emerald-50 text-emerald-700"
                  : syncStatus === "loading" || isSaving
                    ? "bg-amber-50 text-amber-700"
                    : "bg-red-50 text-red-700"
              }`}
            >
              {syncStatus === "loading" ? "Đang tải dữ liệu..." : isSaving ? "Đang đồng bộ..." : syncStatus === "connected" ? "Đã kết nối Sheets" : "Chưa đồng bộ"}
            </span>
            <button onClick={() => { setCurrentYear(today.getFullYear()); setCurrentMonth(today.getMonth()); }} className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 active:scale-95 sm:text-sm">Hôm nay</button>
            <button onClick={() => { setCurrentYear(2027); setCurrentMonth(1); }} className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 active:scale-95 sm:text-sm">Về Tháng 2/2027</button>
            <button onClick={() => openNew(monthStart)} className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 hover:shadow active:scale-95 sm:text-sm">
              <span className="text-lg leading-none">+</span><span>Thêm lịch trình</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Hiển thị:</span>
            {[
              { label: "Sự kiện chuyến đi", value: showEvents, setter: setShowEvents, dot: "bg-blue-600", active: "bg-blue-50 text-blue-700 border-blue-200" },
              { label: "Ngày nghỉ lễ (Nền đỏ)", value: showHolidays, setter: setShowHolidays, dot: "bg-red-600", active: "bg-red-50 text-red-700 border-red-200" },
              { label: "Âm lịch", value: showLunar, setter: setShowLunar, dot: "bg-slate-500", active: "bg-slate-100 text-slate-700 border-slate-200" },
            ].map((item) => (
              <button
                key={item.label}
                onClick={() => item.setter(!item.value)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${item.active} ${item.value ? "" : "opacity-45 line-through"}`}
              >
                <span className={`h-2 w-2 rounded-full ${item.dot}`} />{item.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded bg-gradient-to-br from-red-600 to-red-700" />Nghỉ Tết / Nghỉ bù</span>
            <span><b className="text-red-600">T7/CN</b> Cuối tuần</span>
          </div>
        </div>
      </header>

      <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
        <div className="calendar-grid border-b border-slate-200 bg-slate-50/90">
          {["Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy", "Chủ nhật"].map((day, index) => (
            <div key={day} className={`py-3 text-center text-[11px] font-bold tracking-wide sm:text-sm ${index > 4 ? "text-red-600" : "text-slate-700"}`}>{day}</div>
          ))}
        </div>
        <div className="calendar-grid gap-px bg-slate-200">
          {calendarCells.map((cellDate) => {
            const y = cellDate.getFullYear();
            const m = cellDate.getMonth();
            const d = cellDate.getDate();
            const iso = toISO(y, m, d);
            const isCurrentMonth = m === currentMonth && y === currentYear;
            const dayIndex = (cellDate.getDay() + 6) % 7;
            const isWeekend = dayIndex >= 5;
            const holidayLabel = showHolidays ? OFFICIAL_HOLIDAYS[iso] : undefined;
            const lunar = convertSolar2Lunar(d, m + 1, y);
            const lunarText = lunar.day === 1 ? `${lunar.day}/${lunar.month}` : `${lunar.day}`;
            const dayEvents = showEvents ? events.filter((event) => iso >= event.start && iso <= event.end) : [];
            const isToday = iso === todayISO;

            return (
              <div
                key={iso}
                onClick={(event) => {
                  if ((event.target as HTMLElement).closest(".event-pill")) return;
                  openNew(iso);
                }}
                className={`relative flex min-h-[92px] cursor-pointer flex-col p-1.5 transition-colors sm:min-h-[118px] sm:p-2.5 lg:min-h-[130px] ${
                  holidayLabel ? "holiday-cell" : isCurrentMonth ? "bg-white hover:bg-slate-50/90" : "bg-slate-50/60 text-slate-300 hover:bg-slate-100/70"
                }`}
              >
                <div className="flex flex-col items-center sm:items-start">
                  <div className="flex w-full items-center justify-center sm:justify-between">
                    <span className={`text-base font-bold tabular-nums leading-none sm:text-xl ${
                      holidayLabel ? "text-white" : !isCurrentMonth ? "text-slate-300" : isWeekend ? "text-red-600" : "text-slate-900"
                    } ${isToday && !holidayLabel ? "rounded-lg bg-slate-900 px-1.5 py-0.5 text-white" : ""} ${isToday && holidayLabel ? "underline decoration-2 decoration-amber-300 underline-offset-4" : ""}`}>
                      {pad(d)}
                    </span>
                    <span className={`hidden h-5 w-5 items-center justify-center rounded-md text-xs font-bold opacity-0 transition group-hover:opacity-100 sm:flex ${holidayLabel ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"}`}>+</span>
                  </div>
                  {showLunar && (
                    <span className={`mt-1 text-[10px] font-semibold tabular-nums leading-none sm:text-xs ${
                      holidayLabel ? "text-red-100" : !isCurrentMonth ? "text-slate-300" : lunar.day === 1 || lunar.day === 15 ? "text-red-600" : "text-slate-400"
                    }`}>
                      {lunarText}
                    </span>
                  )}
                  {holidayLabel && <span className="mt-1.5 rounded-md border border-white/20 bg-white/20 px-1.5 py-0.5 text-center text-[9px] font-bold leading-tight text-white sm:text-[11px]">{holidayLabel}</span>}
                </div>
                {dayEvents.length > 0 && (
                  <div className="mt-1.5 flex flex-col gap-1 overflow-hidden">
                    {dayEvents.slice(0, 3).map((event) => {
                      const style = COLOR_STYLES[event.color] || COLOR_STYLES.blue;
                      return (
                        <button
                          type="button"
                          key={event.id}
                          title={`${event.title}${event.time ? ` • ${event.time}` : ""}${event.location ? ` • ${event.location}` : ""}`}
                          onClick={(click) => { click.stopPropagation(); openEdit(event); }}
                          className={`event-pill w-full truncate rounded-md px-1.5 py-0.5 text-left text-[10px] font-semibold shadow-sm sm:text-[11px] ${holidayLabel ? "bg-white text-slate-900" : `${style.bg} ${style.text}`}`}
                        >
                          {event.time && event.start === iso ? `${event.time} ` : ""}{event.title}
                        </button>
                      );
                    })}
                    {dayEvents.length > 3 && <span className={`pl-1 text-[9px] font-semibold sm:text-[10px] ${holidayLabel ? "text-red-100" : "text-slate-500"}`}>+{dayEvents.length - 3} nữa</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-5 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 sm:text-base">Tóm tắt lịch trình trong tháng</h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{monthEvents.length} sự kiện</span>
        </div>
        {monthEvents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-6 text-center text-sm text-slate-400">Chưa có lịch trình nào trong tháng này.</div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {monthEvents.map((event) => {
              const style = COLOR_STYLES[event.color] || COLOR_STYLES.blue;
              const dateRange = event.start === event.end ? formatShortDate(event.start) : `${formatShortDate(event.start)} – ${formatShortDate(event.end)}`;
              return (
                <button
                  type="button"
                  key={event.id}
                  onClick={() => openEdit(event)}
                  className={`flex items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition hover:shadow-sm ${style.border} ${style.softBg}`}
                >
                  <div className="min-w-0">
                    <div className="mb-1 flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.bg}`} />
                      <h3 className="truncate text-sm font-bold text-slate-900">{event.title}</h3>
                    </div>
                    <p className={`text-xs font-medium ${style.softText}`}>{dateRange}{event.time ? ` • ${event.time}` : ""}</p>
                    {event.location && <p className="mt-1 truncate text-xs text-slate-500">📍 {event.location}</p>}
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-slate-400">Sửa</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <footer className="mt-6 text-center text-xs text-slate-400">
        Dữ liệu lịch trình được lưu tự động trên trình duyệt (localStorage) • Hỗ trợ quy đổi Âm lịch Việt Nam (UTC+7)
      </footer>

      {modalOpen && (
        <div onClick={(event) => { if (event.target === event.currentTarget) setModalOpen(false); }} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-sm sm:p-4">
          <div className="animate-modal w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900 sm:text-lg">{editingId ? "Chỉnh sửa lịch trình" : "Thêm lịch trình mới"}</h3>
              <button onClick={() => setModalOpen(false)} className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700">×</button>
            </div>
            <form onSubmit={submitEvent} className="space-y-4 p-5">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">Tên sự kiện / chuyến đi *</label>
                <input value={formTitle} onChange={(event) => setFormTitle(event.target.value)} required placeholder="VD: Về Nghệ An ăn Tết..." className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/30" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">Từ ngày *</label>
                  <input type="date" value={formStart} onChange={(event) => setFormStart(event.target.value)} required className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">Đến ngày *</label>
                  <input type="date" value={formEnd} onChange={(event) => setFormEnd(event.target.value)} required className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">Giờ</label>
                  <input type="time" value={formTime} onChange={(event) => setFormTime(event.target.value)} className="w-full rounded-xl border border-slate-200 px-2.5 py-2.5 text-sm transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                </div>
                <div className="col-span-2">
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">Địa điểm / Ghi chú</label>
                  <input value={formLocation} onChange={(event) => setFormLocation(event.target.value)} placeholder="Bến xe, nhà nội..." className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm transition focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                </div>
              </div>
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-700">Màu nhãn</label>
                <div className="flex items-center gap-2.5">
                  {COLORS.map((color) => (
                    <button type="button" key={color} onClick={() => setSelectedColor(color)} title={color} className={`h-8 w-8 rounded-full transition ${COLOR_STYLES[color].bg} ${selectedColor === color ? "ring-2 ring-offset-2 ring-slate-500" : "opacity-80 hover:opacity-100"}`} />
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                {editingId ? <button type="button" disabled={isSaving} onClick={deleteEvent} className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50">Xóa</button> : <span />}
                <div className="ml-auto flex items-center gap-2">
                  <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100">Hủy</button>
                <button type="submit" disabled={isSaving} className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-95 disabled:opacity-50">{isSaving ? "Đang lưu..." : "Lưu lịch trình"}</button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none fixed bottom-5 right-5 z-50">
          <div className="flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg">
            <span className={`h-2 w-2 rounded-full ${toastError ? "bg-red-400" : "bg-emerald-400"}`} />
            {toast}
          </div>
        </div>
      )}
    </main>
  );
}
