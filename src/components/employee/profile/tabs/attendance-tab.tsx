"use client";

import React, { useState, useMemo } from "react";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  setMonth,
  setYear,
  isWithinInterval,
  startOfDay,
  endOfDay,
  eachMonthOfInterval,
} from "date-fns";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Info,
  ChevronDown,
  Calendar as CalendarIcon,
  CalendarDays,
} from "lucide-react";
import { useMonthlyAttendanceQuery } from "@/hooks/queries/use-attendance";
import { useEmployeeLeavesQuery } from "@/hooks/queries/use-leave";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Attendance, AttendanceStatus } from "@/types/attendance";
import { Leave } from "@/types/leave";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface AttendanceTabProps {
  employeeId: string;
  joiningDate?: string;
  onLeaveClick?: () => void;
}

type ViewMode = "1-month" | "2-months" | "custom";

const formatTimeTo12Hr = (timeStr: string | null | undefined) => {
  if (!timeStr) return "—";
  try {
    let hours = 0;
    let minutes = 0;

    if (timeStr.includes("T")) {
      const timePart = timeStr.split("T")[1];
      const parts = timePart.split(":");
      hours = parseInt(parts[0], 10);
      minutes = parseInt(parts[1], 10);
    } else if (timeStr.includes(":")) {
      const parts = timeStr.split(":");
      hours = parseInt(parts[0], 10);
      minutes = parseInt(parts[1], 10);
    } else {
      return timeStr;
    }

    const ampm = hours >= 12 ? "PM" : "AM";
    const displayHours = hours % 12 || 12;
    const displayMinutes = minutes.toString().padStart(2, "0");
    return `${displayHours.toString().padStart(2, "0")}:${displayMinutes} ${ampm}`;
  } catch {
    return "—";
  }
};

const getUtcDateKey = (dateStr: string): string => {
  if (!dateStr) return "";
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return dateStr.split("T")[0];
  // Handle both UTC midnight (YYYY-MM-DDT00:00:00Z) and IST midnight (T18:30:00Z)
  const adjusted =
    dt.getUTCHours() >= 18 ? new Date(dt.getTime() + 6 * 60 * 60 * 1000) : dt;
  const y = adjusted.getUTCFullYear();
  const m = String(adjusted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(adjusted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const parseUtcDateToLocal = (dateStr: string): Date => {
  const key = getUtcDateKey(dateStr);
  const [y, m, d] = key.split("-").map(Number);
  if (y && m && d) return new Date(y, m - 1, d);
  return new Date(dateStr);
};

const normalizeAttendanceStatus = (
  att: Pick<Attendance, "status" | "punchIn" | "punchOut">
): AttendanceStatus => {
  const lower = String(att.status || "").trim().toLowerCase();
  if (lower === "present") return "Present";
  if (lower === "absent") return "Absent";
  if (lower === "late") return "Late";
  if (lower === "half-day" || lower === "half day" || lower === "halfday") return "Half-Day";
  if (lower === "on leave" || lower === "onleave" || lower === "leave") return "On Leave";
  if (lower === "weeklyoff" || lower === "weekly off" || lower === "week off" || lower === "weekly_off") return "WeeklyOff";
  if (lower === "holiday") return "Holiday";
  if (att.punchIn && att.punchOut) return "Present";
  if (att.punchIn) return "Half-Day";
  return "Absent";
};

const statusColors: Record<AttendanceStatus, string> = {
  Present: "bg-emerald-50 text-emerald-600 border-emerald-100",
  Absent: "bg-rose-50 text-rose-600 border-rose-100",
  Late: "bg-amber-50 text-amber-600 border-amber-100",
  "Half-Day": "bg-orange-50 text-orange-600 border-orange-100",
  "On Leave": "bg-blue-50 text-blue-600 border-blue-100",
  WeeklyOff: "bg-slate-50 text-slate-600 border-slate-200",
  Holiday: "bg-violet-50 text-violet-600 border-violet-100",
};

const statusIcons: Record<AttendanceStatus, React.ElementType> = {
  Present: CheckCircle2,
  Absent: XCircle,
  Late: Clock,
  "Half-Day": AlertCircle,
  "On Leave": Info,
  WeeklyOff: Info,
  Holiday: Info,
};

const monthsList = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function AttendanceTab({ employeeId, joiningDate, onLeaveClick }: AttendanceTabProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("1-month");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [customFrom, setCustomFrom] = useState<Date>(() =>
    startOfMonth(subMonths(new Date(), 1))
  );
  const [customTo, setCustomTo] = useState<Date>(() => endOfMonth(new Date()));
  const [fromPopoverOpen, setFromPopoverOpen] = useState(false);
  const [toPopoverOpen, setToPopoverOpen] = useState(false);

  const monthStr = (currentDate.getMonth() + 1).toString().padStart(2, "0");
  const yearStr = currentDate.getFullYear().toString();
  const monthsCount = viewMode === "2-months" ? 2 : 1;

  const activeRange = useMemo(() => {
    if (viewMode === "custom") {
      const start = customFrom <= customTo ? startOfDay(customFrom) : startOfDay(customTo);
      const end = customFrom <= customTo ? endOfDay(customTo) : endOfDay(customFrom);
      return { start, end };
    }
    if (viewMode === "2-months") {
      const start = startOfMonth(subMonths(currentDate, 1));
      const end = endOfMonth(currentDate);
      return { start, end };
    }
    return {
      start: startOfMonth(currentDate),
      end: endOfMonth(currentDate),
    };
  }, [viewMode, currentDate, customFrom, customTo]);

  const customFromStr =
    viewMode === "custom" ? format(activeRange.start, "yyyy-MM-dd") : undefined;
  const customToStr =
    viewMode === "custom" ? format(activeRange.end, "yyyy-MM-dd") : undefined;

  const { data: attendanceData, isLoading: isAttendanceLoading } =
    useMonthlyAttendanceQuery(
      employeeId,
      monthStr,
      yearStr,
      monthsCount,
      customFromStr,
      customToStr
    );

  const { data: leavesData, isLoading: isLeavesLoading } =
    useEmployeeLeavesQuery(
      employeeId,
      monthStr,
      yearStr,
      monthsCount,
      customFromStr,
      customToStr
    );

  const isLoading = isAttendanceLoading || isLeavesLoading;

  const displayMonths = useMemo(() => {
    return eachMonthOfInterval({
      start: startOfMonth(activeRange.start),
      end: startOfMonth(activeRange.end),
    });
  }, [activeRange]);

  const nextPeriod = () => setCurrentDate(addMonths(currentDate, 1));
  const prevPeriod = () => setCurrentDate(subMonths(currentDate, 1));
  const goToToday = () => {
    const now = new Date();
    setCurrentDate(now);
    if (viewMode === "custom") {
      setCustomFrom(startOfMonth(subMonths(now, 1)));
      setCustomTo(endOfMonth(now));
    }
  };

  const handleMonthChange = (monthIdx: number) => {
    setCurrentDate(setMonth(currentDate, monthIdx));
  };

  const handleYearChange = (year: number) => {
    setCurrentDate(setYear(currentDate, year));
  };

  const years = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const range = [];
    for (let i = currentYear - 10; i <= currentYear + 10; i++) {
      range.push(i);
    }
    return range;
  }, []);

  const attendanceMap = useMemo(() => {
    const map: Record<string, Attendance> = {};
    attendanceData?.data?.forEach((item) => {
      const dateKey = getUtcDateKey(item.date);
      if (!dateKey) return;
      const normalizedItem: Attendance = {
        ...item,
        status: normalizeAttendanceStatus(item),
      };
      const existing = map[dateKey];
      if (!existing) {
        map[dateKey] = normalizedItem;
        return;
      }
      const itemHasActivity =
        Boolean(normalizedItem.punchIn) ||
        Boolean(normalizedItem.punchOut) ||
        normalizedItem.status !== "Absent";
      const existingHasActivity =
        Boolean(existing.punchIn) ||
        Boolean(existing.punchOut) ||
        existing.status !== "Absent";
      if (itemHasActivity && !existingHasActivity) {
        map[dateKey] = normalizedItem;
      }
    });
    return map;
  }, [attendanceData]);

  const leaves = useMemo<Leave[]>(() => {
    if (leavesData?.data) return leavesData.data;
    if (attendanceData?.leaves) return attendanceData.leaves;
    return [];
  }, [leavesData, attendanceData]);

  const getActiveLeaveForDay = React.useCallback(
    (day: Date): Leave | undefined => {
      const dayStart = startOfDay(day);
      // Prefer Approved over Pending if overlapping
      const matching = leaves.filter(
        (leave) =>
          leave.status !== "Rejected" &&
          isWithinInterval(dayStart, {
            start: startOfDay(parseUtcDateToLocal(leave.fromDate)),
            end: endOfDay(parseUtcDateToLocal(leave.toDate)),
          })
      );
      return (
        matching.find((l) => l.status === "Approved") || matching[0]
      );
    },
    [leaves]
  );

  const joiningKey = joiningDate ? getUtcDateKey(joiningDate) : "";

  const resolveDayDisplay = React.useCallback(
    (day: Date, todayEnd: Date) => {
      const dateKey = format(day, "yyyy-MM-dd");
      const attendance = attendanceMap[dateKey];

      // Before joining, a day counts only if work was actually recorded on it
      const hasWork = Boolean(
        attendance &&
          (attendance.punchIn ||
            attendance.punchOut ||
            ["Present", "Late", "Half-Day"].includes(attendance.status))
      );
      if (joiningKey && dateKey < joiningKey && !hasWork) {
        return {
          attendance: undefined,
          activeLeave: undefined,
          hasRealAttendance: false,
          resolvedStatus: null,
          isBeforeJoining: true,
        };
      }

      const activeLeave = getActiveLeaveForDay(day);

      const hasRealAttendance = Boolean(
        attendance &&
          (Boolean(attendance.punchIn) ||
            Boolean(attendance.punchOut) ||
            (attendance.status !== "Absent" && attendance.status !== "On Leave"))
      );

      let resolvedStatus: AttendanceStatus | null = null;
      if (hasRealAttendance && attendance) {
        resolvedStatus = attendance.status;
      } else if (activeLeave) {
        resolvedStatus = "On Leave";
      } else if (attendance) {
        resolvedStatus = attendance.status;
      } else if (day <= todayEnd) {
        resolvedStatus = "Absent";
      }

      return {
        attendance,
        activeLeave,
        hasRealAttendance,
        resolvedStatus,
        isBeforeJoining: false,
      };
    },
    [attendanceMap, getActiveLeaveForDay, joiningKey]
  );

  const computeStatsForDays = React.useCallback(
    (days: Date[]) => {
      let present = 0;
      let absent = 0;
      let late = 0;
      let halfDay = 0;
      let onLeave = 0;
      let approvedLeaveDays = 0;
      let pendingLeaveDays = 0;
      let holiday = 0;
      let weeklyOff = 0;
      let overtimeHours = 0;

      const todayEnd = endOfDay(new Date());

      days.forEach((day) => {
        const { attendance, activeLeave, resolvedStatus } = resolveDayDisplay(
          day,
          todayEnd
        );

        if (attendance) {
          overtimeHours += attendance.overtimeHours || 0;
        }

        if (resolvedStatus === "Present") present++;
        else if (resolvedStatus === "Absent") absent++;
        else if (resolvedStatus === "Late") late++;
        else if (resolvedStatus === "Half-Day") halfDay++;
        else if (resolvedStatus === "Holiday") holiday++;
        else if (resolvedStatus === "WeeklyOff") weeklyOff++;
        else if (resolvedStatus === "On Leave") {
          onLeave++;
          if (activeLeave?.status === "Pending") pendingLeaveDays++;
          else approvedLeaveDays++;
        }
      });

      return {
        present,
        absent,
        late,
        halfDay,
        onLeave,
        approvedLeaveDays,
        pendingLeaveDays,
        holiday,
        weeklyOff,
        overtimeHours: Number(overtimeHours.toFixed(2)),
      };
    },
    [resolveDayDisplay]
  );

  const stats = useMemo(() => {
    const daysInRange = eachDayOfInterval({
      start: activeRange.start,
      end: activeRange.end,
    });
    return computeStatsForDays(daysInRange);
  }, [activeRange, computeStatsForDays]);

  const computeMonthMiniStats = React.useCallback(
    (monthDate: Date) => {
      const start = startOfMonth(monthDate);
      const end = endOfMonth(monthDate);
      const effectiveStart = start < activeRange.start ? activeRange.start : start;
      const effectiveEnd = end > activeRange.end ? activeRange.end : end;
      if (effectiveStart > effectiveEnd) {
        return computeStatsForDays([]);
      }
      return computeStatsForDays(
        eachDayOfInterval({ start: effectiveStart, end: effectiveEnd })
      );
    },
    [activeRange, computeStatsForDays]
  );

  const twoMonthStartDate = subMonths(currentDate, 1);

  // Per-month split shown under each combined total (kept to 3 months so it fits the card)
  const monthlyBreakdown =
    displayMonths.length > 1 && displayMonths.length <= 3
      ? displayMonths.map((monthDate) => ({
          label: format(monthDate, "MMM"),
          stats: computeMonthMiniStats(monthDate),
        }))
      : [];

  return (
    <div className="p-8 bg-slate-50/50 min-h-[600px] flex flex-col gap-6">
      {/* Calendar Header */}
      <div className="flex flex-col gap-5 bg-white p-6 rounded-2xl border shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 md:gap-6">
            {viewMode === "custom" ? (
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-col">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                    From Date
                  </span>
                  <Popover open={fromPopoverOpen} onOpenChange={setFromPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className="h-10 rounded-xl border-slate-200 font-bold text-sm gap-2"
                      >
                        <CalendarIcon className="h-4 w-4 text-[#2eb88a]" />
                        {format(activeRange.start, "dd MMM yyyy")}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0 rounded-2xl" align="start">
                      <Calendar
                        mode="single"
                        captionLayout="dropdown"
                        defaultMonth={activeRange.start}
                        selected={activeRange.start}
                        onSelect={(d) => {
                          if (!d) return;
                          if (d > activeRange.end) {
                            setCustomFrom(activeRange.end);
                            setCustomTo(d);
                          } else {
                            setCustomFrom(d);
                          }
                          setFromPopoverOpen(false);
                        }}
                        startMonth={new Date(2000, 0)}
                        endMonth={new Date(new Date().getFullYear() + 5, 11)}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>

                <span className="text-slate-300 font-bold mt-4">—</span>

                <div className="flex flex-col">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                    To Date
                  </span>
                  <Popover open={toPopoverOpen} onOpenChange={setToPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className="h-10 rounded-xl border-slate-200 font-bold text-sm gap-2"
                      >
                        <CalendarIcon className="h-4 w-4 text-[#2eb88a]" />
                        {format(activeRange.end, "dd MMM yyyy")}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0 rounded-2xl" align="start">
                      <Calendar
                        mode="single"
                        captionLayout="dropdown"
                        defaultMonth={activeRange.end}
                        selected={activeRange.end}
                        onSelect={(d) => {
                          if (!d) return;
                          if (d < activeRange.start) {
                            setCustomTo(activeRange.start);
                            setCustomFrom(d);
                          } else {
                            setCustomTo(d);
                          }
                          setToPopoverOpen(false);
                        }}
                        startMonth={new Date(2000, 0)}
                        endMonth={new Date(new Date().getFullYear() + 5, 11)}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
            ) : (
              <div className="flex flex-col">
                <div className="flex flex-wrap items-center gap-2">
                  {viewMode === "2-months" && (
                    <>
                      <span className="text-2xl font-bold text-slate-700 tracking-tight">
                        {format(twoMonthStartDate, "MMMM yyyy")}
                      </span>
                      <span className="text-xl font-bold text-slate-300">—</span>
                    </>
                  )}

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="text-2xl font-bold text-slate-900 tracking-tight hover:text-[#2eb88a] transition-colors flex items-center gap-1 group outline-none">
                        {format(currentDate, "MMMM")}
                        <ChevronDown className="h-4 w-4 text-slate-300 group-hover:text-[#2eb88a] transition-colors" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="max-h-64 overflow-y-auto">
                      {monthsList.map((month, idx) => (
                        <DropdownMenuItem
                          key={month}
                          onClick={() => handleMonthChange(idx)}
                        >
                          {month}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="text-2xl font-bold text-slate-900 tracking-tight hover:text-[#2eb88a] transition-colors flex items-center gap-1 group outline-none">
                        {format(currentDate, "yyyy")}
                        <ChevronDown className="h-4 w-4 text-slate-300 group-hover:text-[#2eb88a] transition-colors" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="max-h-64 overflow-y-auto">
                      {years.map((year) => (
                        <DropdownMenuItem
                          key={year}
                          onClick={() => handleYearChange(year)}
                        >
                          {year}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">
                  {viewMode === "2-months"
                    ? "2-Month Attendance & Leave Records"
                    : "Attendance Records"}
                </p>
              </div>
            )}

            {viewMode !== "custom" && (
              <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-xl border">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={prevPeriod}
                  className="h-9 w-9 text-slate-500"
                >
                  <ChevronLeft className="h-5 w-5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={goToToday}
                  className="h-9 px-4 text-xs font-bold text-slate-600 hover:bg-white hover:shadow-sm"
                >
                  Today
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={nextPeriod}
                  className="h-9 w-9 text-slate-500"
                >
                  <ChevronRight className="h-5 w-5" />
                </Button>
              </div>
            )}
          </div>

          {/* Period Mode Toggle */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl self-start lg:self-auto">
            {(
              [
                { id: "1-month", label: "1 Month" },
                { id: "2-months", label: "2 Months" },
                { id: "custom", label: "Custom Range" },
              ] as { id: ViewMode; label: string }[]
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                className={cn(
                  "px-3.5 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap",
                  viewMode === mode.id
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                )}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-slate-100">
          {Object.entries(statusColors).map(([status, colorClass]) => (
            <div key={status} className="flex items-center gap-2">
              <div
                className={cn(
                  "w-2.5 h-2.5 rounded-full border",
                  colorClass.split(" ")[2].replace("border-", "bg-")
                )}
              />
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                {status}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Stats */}
      <div className="flex flex-col gap-2">
        {viewMode !== "1-month" && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <span className="text-[11px] font-black uppercase tracking-widest text-slate-500">
              Combined Total ({format(activeRange.start, "dd MMM yyyy")} – {format(activeRange.end, "dd MMM yyyy")})
            </span>
            <span className="text-[11px] font-semibold text-slate-400">
              Each month&apos;s individual count is shown in its calendar header below
            </span>
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          {
            label: "Present",
            value: stats.present,
            getValue: (s: typeof stats) => s.present,
            sub: stats.overtimeHours > 0 ? `+${stats.overtimeHours}h OT` : undefined,
            color: "text-emerald-600",
            bg: "bg-emerald-50",
            icon: CheckCircle2,
          },
          {
            label: "Absent",
            value: stats.absent,
            getValue: (s: typeof stats) => s.absent,
            color: "text-rose-600",
            bg: "bg-rose-50",
            icon: XCircle,
          },
          {
            label: "On Leave",
            value: stats.onLeave,
            getValue: (s: typeof stats) => s.onLeave,
            sub:
              stats.pendingLeaveDays > 0
                ? `${stats.approvedLeaveDays} Appr · ${stats.pendingLeaveDays} Pend`
                : stats.onLeave > 0
                  ? `${stats.approvedLeaveDays} Approved`
                  : undefined,
            color: "text-blue-600",
            bg: "bg-blue-50",
            icon: CalendarDays,
            onClick: onLeaveClick,
          },
          {
            label: "Half-Day",
            value: stats.halfDay,
            getValue: (s: typeof stats) => s.halfDay,
            color: "text-orange-600",
            bg: "bg-orange-50",
            icon: AlertCircle,
          },
          {
            label: "Holiday / Off",
            value: stats.holiday + stats.weeklyOff,
            getValue: (s: typeof stats) => s.holiday + s.weeklyOff,
            sub:
              stats.weeklyOff > 0
                ? `${stats.holiday} Hol · ${stats.weeklyOff} Off`
                : undefined,
            color: "text-violet-600",
            bg: "bg-violet-50",
            icon: CalendarIcon,
          },
          {
            label: "Late",
            value: stats.late,
            getValue: (s: typeof stats) => s.late,
            color: "text-amber-600",
            bg: "bg-amber-50",
            icon: Clock,
          },
        ].map((stat) => (
          <div
            key={stat.label}
            onClick={stat.onClick}
            className={cn(
              "bg-white p-4 rounded-2xl border shadow-sm flex items-center justify-between transition-all",
              stat.onClick && "cursor-pointer hover:border-blue-200 hover:shadow-md"
            )}
          >
            <div>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                {stat.label}
              </p>
              <p className={cn("text-xl font-black mt-1", stat.color)}>
                {stat.value}
              </p>
              {monthlyBreakdown.length > 0 && (
                <p className="text-[10px] font-bold text-slate-500 mt-0.5">
                  {monthlyBreakdown
                    .map((m) => `${m.label} ${stat.getValue(m.stats)}`)
                    .join(" + ")}
                </p>
              )}
              {stat.sub && (
                <p className="text-[10px] font-bold text-slate-400 mt-0.5">
                  {stat.sub}
                </p>
              )}
            </div>
            <div
              className={cn(
                "w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0",
                stat.bg,
                stat.color
              )}
            >
              <stat.icon className="h-5 w-5" />
            </div>
          </div>
        ))}
        </div>
      </div>

      {/* Calendar Grids (1 or multiple months) */}
      <div className="flex flex-col gap-6">
        {displayMonths.map((monthDate) => {
          const mStart = startOfMonth(monthDate);
          const mEnd = endOfMonth(mStart);
          const gridStart = startOfWeek(mStart);
          const gridEnd = endOfWeek(mEnd);
          const calendarDays = eachDayOfInterval({ start: gridStart, end: gridEnd });
          const mini = computeMonthMiniStats(monthDate);

          return (
            <div
              key={format(monthDate, "yyyy-MM")}
              className="bg-white rounded-2xl border shadow-sm overflow-hidden flex flex-col"
            >
              {/* Show per-month banner when viewing multiple months or custom range */}
              {(displayMonths.length > 1 || viewMode === "custom") && (
                <div className="px-6 py-4 border-b bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CalendarIcon className="h-4 w-4 text-[#2eb88a]" />
                    <h3 className="text-base font-bold text-slate-800">
                      {format(monthDate, "MMMM yyyy")}
                    </h3>
                    <span className="text-[11px] font-semibold text-slate-400">
                      (This month only)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100">
                      Present: {mini.present}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 border border-rose-100">
                      Absent: {mini.absent}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-600 border border-blue-100">
                      On Leave: {mini.onLeave}
                    </span>
                    {mini.halfDay > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-orange-50 text-orange-600 border border-orange-100">
                        Half-Day: {mini.halfDay}
                      </span>
                    )}
                    {mini.late > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-600 border border-amber-100">
                        Late: {mini.late}
                      </span>
                    )}
                    {(mini.holiday + mini.weeklyOff) > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-violet-50 text-violet-600 border border-violet-100">
                        Holiday/Off: {mini.holiday + mini.weeklyOff}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Days of week header */}
              <div className="grid grid-cols-7 border-b bg-slate-50/50">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                  (day) => (
                    <div key={day} className="py-4 text-center">
                      <span className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-400">
                        {day}
                      </span>
                    </div>
                  )
                )}
              </div>

              {/* Grid Cells */}
              <div className="flex-1 grid grid-cols-7 auto-rows-fr">
                {isLoading
                  ? Array.from({ length: 35 }).map((_, i) => (
                      <div key={i} className="border-r border-b p-4 min-h-[120px]">
                        <Skeleton className="h-4 w-6 mb-4" />
                        <Skeleton className="h-8 w-full rounded-lg" />
                      </div>
                    ))
                  : calendarDays.map((day, idx) => {
                      const isCurrentMonth = isSameMonth(day, monthDate);
                      const isInCustomRange =
                        viewMode !== "custom" ||
                        isWithinInterval(startOfDay(day), {
                          start: startOfDay(activeRange.start),
                          end: endOfDay(activeRange.end),
                        });
                      const isActiveCell = isCurrentMonth && isInCustomRange;
                      const isToday = isSameDay(day, new Date());
                      const todayEnd = endOfDay(new Date());
                      const {
                        attendance,
                        activeLeave,
                        hasRealAttendance,
                        resolvedStatus,
                        isBeforeJoining,
                      } = resolveDayDisplay(day, todayEnd);

                      const StatusIcon = resolvedStatus
                        ? statusIcons[resolvedStatus]
                        : null;

                      return (
                        <div
                          key={idx}
                          className={cn(
                            "border-r border-b p-4 min-h-[140px] transition-colors flex flex-col gap-3",
                            !isActiveCell ? "bg-slate-50/50 opacity-55" : "bg-white",
                            idx % 7 === 6 ? "border-r-0" : ""
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={cn(
                                "text-sm font-bold w-7 h-7 flex items-center justify-center rounded-full transition-colors",
                                isToday
                                  ? "bg-[#2eb88a] text-white shadow-md shadow-emerald-200"
                                  : isActiveCell
                                    ? "text-slate-800"
                                    : "text-slate-300"
                              )}
                            >
                              {format(day, "d")}
                            </span>
                            {attendance && attendance.overtimeHours > 0 && (
                              <span className="text-[9px] font-black text-amber-500 uppercase tracking-tighter">
                                +{attendance.overtimeHours}h OT
                              </span>
                            )}
                          </div>

                          {isActiveCell ? (
                            hasRealAttendance && attendance ? (
                              <div className="flex flex-col gap-2">
                                <div
                                  className={cn(
                                    "flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[10px] font-bold uppercase tracking-tight",
                                    statusColors[
                                      attendance.status as AttendanceStatus
                                    ]
                                  )}
                                >
                                  {StatusIcon && <StatusIcon className="h-3 w-3" />}
                                  {attendance.status}
                                </div>

                                {attendance.punchIn && (
                                  <div className="flex flex-col gap-1 px-1">
                                    <div className="flex items-center justify-between text-[10px] font-bold">
                                      <span className="text-slate-400 uppercase tracking-tighter">
                                        In:
                                      </span>
                                      <span className="text-slate-700">
                                        {formatTimeTo12Hr(attendance.punchIn)}
                                      </span>
                                    </div>
                                    {attendance.punchOut ? (
                                      <div className="flex items-center justify-between text-[10px] font-bold">
                                        <span className="text-slate-400 uppercase tracking-tighter">
                                          Out:
                                        </span>
                                        <span className="text-slate-700">
                                          {formatTimeTo12Hr(attendance.punchOut)}
                                        </span>
                                      </div>
                                    ) : (
                                      <div className="flex items-center justify-between text-[10px] font-bold">
                                        <span className="text-slate-400 uppercase tracking-tighter">
                                          Out:
                                        </span>
                                        <span className="text-amber-500 animate-pulse italic">
                                          — Missed
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {activeLeave && (
                                  <LeaveCellBadge
                                    leave={activeLeave}
                                    onClick={onLeaveClick}
                                    compact
                                  />
                                )}
                              </div>
                            ) : resolvedStatus === "On Leave" && activeLeave ? (
                              <LeaveCellBadge
                                leave={activeLeave}
                                onClick={onLeaveClick}
                              />
                            ) : resolvedStatus ? (
                              <div className="flex flex-col gap-2">
                                <div
                                  className={cn(
                                    "flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[10px] font-bold uppercase tracking-tight",
                                    statusColors[resolvedStatus]
                                  )}
                                >
                                  {StatusIcon && <StatusIcon className="h-3 w-3" />}
                                  {resolvedStatus}
                                </div>
                              </div>
                            ) : isBeforeJoining ? (
                              <span className="px-1 text-[10px] font-bold text-slate-400">
                                Not joined yet
                              </span>
                            ) : null
                          ) : null}
                        </div>
                      );
                    })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LeaveCellBadge({
  leave,
  onClick,
  compact = false,
}: {
  leave: Leave;
  onClick?: () => void;
  compact?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {compact ? (
          <div
            onClick={() => onClick?.()}
            className="flex flex-col gap-0.5 mt-1 pt-1 border-t border-slate-100/50 cursor-pointer group/leave active:scale-95 transition-transform"
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className={cn(
                  "text-[8px] font-black uppercase tracking-tighter",
                  leave.status === "Approved"
                    ? "text-emerald-500"
                    : leave.status === "Rejected"
                      ? "text-rose-500"
                      : "text-amber-500"
                )}
              >
                {leave.status}
              </span>
              <span className="text-[8px] font-black text-slate-400 uppercase tracking-tighter">
                {leave.isPaid ? "Paid" : "Unpaid"}
              </span>
            </div>
            <span className="text-[9px] font-bold text-blue-500 italic truncate group-hover/leave:text-blue-600 transition-colors">
              {leave.leaveType} Leave
            </span>
            {leave.reason && (
              <span className="text-[8px] text-slate-400 italic truncate leading-tight mt-0.5">
                &quot;{leave.reason}&quot;
              </span>
            )}
          </div>
        ) : (
          <div
            onClick={() => onClick?.()}
            className="flex flex-col gap-2 cursor-pointer group/leave active:scale-95 transition-transform"
          >
            <div
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[10px] font-bold uppercase tracking-tight transition-all group-hover/leave:shadow-sm group-hover/leave:border-blue-200",
                statusColors["On Leave"]
              )}
            >
              <Info className="h-3 w-3" />
              On Leave
            </div>
            <div className="px-1 flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-blue-500 italic group-hover/leave:text-blue-600 transition-colors">
                  {leave.leaveType}
                </span>
                <span className="text-[9px] font-black text-slate-400 uppercase tracking-tighter">
                  {leave.isPaid ? "Paid" : "Unpaid"}
                </span>
              </div>
              <span
                className={cn(
                  "text-[9px] font-black uppercase tracking-tighter",
                  leave.status === "Approved"
                    ? "text-emerald-500"
                    : leave.status === "Rejected"
                      ? "text-rose-500"
                      : "text-amber-500"
                )}
              >
                {leave.status}
              </span>
              {leave.reason && (
                <span className="text-[8px] text-slate-400 italic truncate leading-tight mt-0.5">
                  &quot;{leave.reason}&quot;
                </span>
              )}
            </div>
          </div>
        )}
      </TooltipTrigger>
      <TooltipContent
        side="bottom"
        className="max-w-[220px] p-0 bg-slate-900 border-slate-800 shadow-2xl rounded-xl overflow-hidden"
      >
        <div className="p-3 space-y-2">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">
              Leave Detail
            </span>
            <span
              className={cn(
                "text-[8px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-tighter",
                leave.status === "Approved"
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                  : leave.status === "Rejected"
                    ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                    : "bg-amber-500/10 text-amber-400 border-amber-500/20"
              )}
            >
              {leave.status}
            </span>
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-white italic font-heading">
              {leave.leaveType} Leave
            </p>
            <p className="text-[10px] text-slate-400 font-medium">
              {format(parseUtcDateToLocal(leave.fromDate), "MMM d")} —{" "}
              {format(parseUtcDateToLocal(leave.toDate), "MMM d, yyyy")}
            </p>
          </div>
          {leave.reason && (
            <div className="pt-2 border-t border-slate-800">
              <p className="text-[10px] font-medium leading-relaxed text-slate-300 italic">
                &quot;{leave.reason}&quot;
              </p>
            </div>
          )}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
