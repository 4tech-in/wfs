import { PayrollPolicy, PayrollPolicyHeads } from "@/types/payroll-policy"
import { SalaryType } from "@/types/salary"

const HEADS: { key: keyof PayrollPolicyHeads; label: string; unit: "%" | "₹" }[] = [
  { key: "basic", label: "Basic Pay", unit: "₹" },
  { key: "hra", label: "HRA", unit: "%" },
  { key: "conveyance", label: "Conveyance", unit: "%" },
  { key: "pfEmployee", label: "PF (Employee)", unit: "%" },
  { key: "pfEmployer", label: "PF (Company)", unit: "%" },
  { key: "esiEmployee", label: "ESI (Employee)", unit: "%" },
  { key: "esiEmployer", label: "ESI (Company)", unit: "%" },
  { key: "lwfEmployee", label: "LWF (Employee)", unit: "₹" },
  { key: "lwfEmployer", label: "LWF (Company)", unit: "₹" },
  { key: "overtimeHourlyRate", label: "Overtime / hour", unit: "₹" },
]

interface PayrollPolicyDetailsProps {
  policy: PayrollPolicy
  salaryType: SalaryType
  /** Salary amount being set; used to show what each % is worth for a full month */
  rate?: number
}

export function PayrollPolicyDetails({ policy, salaryType, rate = 0 }: PayrollPolicyDetailsProps) {
  const isMonthly = salaryType === "monthly"

  return (
    <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-slate-800">{policy.name}</span>
        <span className="text-[11px] font-semibold text-slate-600">
          Sunday policy: {policy.sundayPolicyActive ? "Active" : "Inactive"}
        </span>
      </div>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
        {HEADS.map(({ key, label, unit }) => {
          const value = policy.heads?.[key] ?? 0
          return (
            <div key={key} className="flex items-center justify-between gap-2">
              <dt className="text-slate-500 font-medium">{label}</dt>
              <dd className="font-bold text-slate-800 text-right">
                {unit === "₹" ? `₹${value.toLocaleString()}` : `${value}%`}
                {unit === "%" && isMonthly && rate > 0 && value > 0 && (
                  <span className="ml-1 font-medium text-slate-500">
                    (₹{((rate * value) / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })})
                  </span>
                )}
              </dd>
            </div>
          )
        })}
      </dl>
      <p className="text-[11px] text-slate-500">
        {isMonthly
          ? "Amounts in brackets are for a full month. If overtime is ₹0, the rate is worked out from the salary."
          : "For hourly and daily salaries, only the overtime rate from this policy is used."}
      </p>
    </div>
  )
}
