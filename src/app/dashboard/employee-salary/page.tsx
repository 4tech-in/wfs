"use client"

import * as React from "react"
import { useCompanyDropdownInfiniteQuery } from "@/hooks/queries/use-company"
import { useEmployeesDropdownInfiniteQuery } from "@/hooks/queries/use-employees-query"
import { useCreateSalaryMutation, useSalariesQuery, useDeleteSalaryMutation, useUpdateSalaryMutation } from "@/hooks/queries/use-salary"
import { SalaryType, SalaryPayload, SalaryListItem } from "@/types/salary"
import { EmployeeDropdownItem } from "@/types/employee"
import { CompanyListItem } from "@/types/company"
import { Building2, Banknote, User, Loader2, Save, Plus, Calculator, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { InfiniteScrollSelect } from "@/components/ui/infinite-scroll-select"
import { EmployeeMultiSelect } from "@/components/employee/employee-multi-select"
import { PayrollPolicyDetails } from "@/components/dashboard/payroll-policy-details"
import { usePayrollPoliciesQuery } from "@/hooks/queries/use-payroll-policies"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { PaginationState } from "@tanstack/react-table"
import { SalaryTable } from "./salary-table"
import { CalculateAllSalaryDialog } from "./calculate-all-salary-dialog"
import { useDebounce } from "@/hooks/use-debounce"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"

// Select options that are not a policy id
const KEEP_POLICY = "keep"
const NO_POLICY = "none"

export default function EmployeeSalaryPage() {
    const [open, setOpen] = React.useState(false)
    const [calculateAllOpen, setCalculateAllOpen] = React.useState(false)
    const [selectedCompany, setSelectedCompany] = React.useState<{ id: string, name: string } | null>(null)
    const [companySearchTerm, setCompanySearchTerm] = React.useState("")
    const [search, setSearch] = React.useState("")
    const debouncedSearch = useDebounce(search, 400)
    const [selectedEmployeeIds, setSelectedEmployeeIds] = React.useState<string[]>([])
    const [, setSelectedEmployees] = React.useState<EmployeeDropdownItem[]>([])
    const [applyToAll, setApplyToAll] = React.useState(false)
    const [editingEmployee, setEditingEmployee] = React.useState<{ id: string, name: string, employeeId?: string } | null>(null)
    const [salaryType, setSalaryType] = React.useState<SalaryType>("monthly")
    const [rate, setRate] = React.useState<string>("")
    const [policyChoice, setPolicyChoice] = React.useState<string>(KEEP_POLICY)
    const [editingSalary, setEditingSalary] = React.useState<string | null>(null)
    const [pagination, setPagination] = React.useState<PaginationState>({
        pageIndex: 0,
        pageSize: 10,
    })

    const handleSearchChange = React.useCallback((value: string) => {
        setSearch(value)
        setPagination(prev => ({ ...prev, pageIndex: 0 }))
    }, [])

    const {
        data: companyData,
        fetchNextPage: fetchNextCompanies,
        hasNextPage: hasMoreCompanies,
        isFetchingNextPage: isFetchingMoreCompanies,
        isLoading: isCompaniesLoading,
    } = useCompanyDropdownInfiniteQuery({ search: companySearchTerm })

    const { data: salaryListData, isLoading: isSalaryLoading } = useSalariesQuery(
        pagination.pageIndex + 1,
        pagination.pageSize,
        debouncedSearch
    )

    const { data: policiesData, isLoading: isPoliciesLoading } = usePayrollPoliciesQuery()
    const policies = policiesData?.data || []
    const selectedPolicy = policies.find(p => p._id === policyChoice)
    const payrollPolicyId =
        policyChoice === KEEP_POLICY ? undefined : policyChoice === NO_POLICY ? null : policyChoice

    const isWholeCompany = !editingSalary && applyToAll && !!selectedCompany
    const { data: companyEmployeesData, isFetching: isCountFetching } = useEmployeesDropdownInfiniteQuery(
        { companyId: selectedCompany?.id },
        isWholeCompany
    )
    const companyEmployeeCount = companyEmployeesData?.pages[0]?.pagination?.total
    const hasTarget = isWholeCompany
        ? !isCountFetching && !!companyEmployeeCount
        : selectedEmployeeIds.length > 0

    const createSalaryMutation = useCreateSalaryMutation()
    const updateSalaryMutation = useUpdateSalaryMutation()
    const deleteSalaryMutation = useDeleteSalaryMutation()

    const allCompanies = companyData?.pages.flatMap(page => page.data) || []

    const handleDelete = (userId: string) => {
        if (window.confirm("Are you sure you want to delete this salary configuration?")) {
            deleteSalaryMutation.mutate(userId)
        }
    }

    const handleEdit = (item: SalaryListItem) => {
        const emp = item.user || item.userId
        if (!emp) return

        setEditingSalary(emp._id)
        setEditingEmployee({
            id: emp._id,
            name: emp.otherName || emp.name,
            employeeId: emp.employeeId,
        })
        setSelectedEmployeeIds([emp._id])
        
        let type: SalaryType = "monthly"
        let rateValue = ""
        
        if (item.hourly) {
            type = "hourly"
            rateValue = item.hourlyRate?.toString() || ""
        } else if (item.daily) {
            type = "daily"
            rateValue = item.dailyRate?.toString() || ""
        } else {
            type = "monthly"
            rateValue = item.monthlySalary?.toString() || ""
        }
        
        setSalaryType(type)
        setRate(rateValue)
        setPolicyChoice(emp.payrollPolicyId?._id || NO_POLICY)
        setOpen(true)
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (editingSalary) {
            if (!rate) return

            const payload: SalaryPayload = {
                userId: editingSalary,
                hourly: salaryType === "hourly",
                monthly: salaryType === "monthly",
                daily: salaryType === "daily",
                monthlySalary: salaryType === "monthly" ? Number(rate) : undefined,
                hourlyRate: salaryType === "hourly" ? Number(rate) : undefined,
                dailyRate: salaryType === "daily" ? Number(rate) : undefined,
                payrollPolicyId,
            }

            updateSalaryMutation.mutate({ userId: editingSalary, data: payload }, {
                onSuccess: () => {
                    handleCloseDialog()
                }
            })
        } else {
            if (!hasTarget || !rate) return
            if (isWholeCompany && !window.confirm(
                `Set ${salaryType} salary ₹${Number(rate).toLocaleString()} for all ${companyEmployeeCount} employees of ${selectedCompany.name}?\n\n` +
                `Policy: ${selectedPolicy?.name ?? (policyChoice === NO_POLICY ? "No policy" : "Keep current policy")}\n\n` +
                "Any salary already set for these employees will be replaced."
            )) return

            const payload: SalaryPayload = {
                ...(isWholeCompany
                    ? { allEmployeesOfCompanyId: selectedCompany.id }
                    : { userIds: selectedEmployeeIds, userId: selectedEmployeeIds[0] }),
                hourly: salaryType === "hourly",
                monthly: salaryType === "monthly",
                daily: salaryType === "daily",
                monthlySalary: salaryType === "monthly" ? Number(rate) : undefined,
                hourlyRate: salaryType === "hourly" ? Number(rate) : undefined,
                dailyRate: salaryType === "daily" ? Number(rate) : undefined,
                payrollPolicyId,
            }

            createSalaryMutation.mutate(payload, {
                onSuccess: () => {
                    handleCloseDialog()
                }
            })
        }
    }

    const handleCloseDialog = () => {
        setRate("")
        setPolicyChoice(KEEP_POLICY)
        setSelectedEmployeeIds([])
        setSelectedEmployees([])
        setSelectedCompany(null)
        setApplyToAll(false)
        setEditingSalary(null)
        setEditingEmployee(null)
        setSalaryType("monthly")
        setOpen(false)
    }

    return (
        <div className="flex flex-col gap-8 p-4 md:p-8 max-w-7xl mx-auto">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="space-y-1">
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900 font-heading italic">Employee Salary</h1>
                    <p className="text-slate-500 text-sm font-medium">
                        View and manage employee compensation rates.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <Button 
                        type="button"
                        variant="outline"
                        onClick={() => setCalculateAllOpen(true)}
                        className="h-11 px-5 rounded-xl border-indigo-200/80 bg-indigo-50/70 hover:bg-indigo-100/80 text-indigo-700 font-bold shadow-sm transition-all active:scale-95 gap-2"
                    >
                        <Calculator className="h-4 w-4 text-indigo-600" />
                        Calculate All Salaries
                    </Button>

                    <Dialog 
                        open={open} 
                        onOpenChange={(isOpen) => {
                            if (!isOpen) handleCloseDialog()
                            else setOpen(isOpen)
                        }}
                    >
                        <DialogTrigger asChild>
                            <Button 
                                onClick={() => {
                                    handleCloseDialog()
                                    setOpen(true)
                                }}
                                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold h-11 px-6 rounded-xl shadow-lg shadow-indigo-500/20 transition-all active:scale-95 gap-2"
                            >
                                <Plus className="h-4 w-4" />
                                Set Employee Salary
                            </Button>
                        </DialogTrigger>
                    <DialogContent className="sm:max-w-[540px] max-h-[90vh] overflow-y-auto border-none shadow-2xl p-0 gap-0 rounded-[28px]">
                        <DialogHeader className="bg-slate-50/80 p-8 border-b border-slate-100 sticky top-0 z-10 backdrop-blur-md">
                            <DialogTitle className="text-xl font-bold text-slate-800 flex items-center gap-2">
                                <Banknote className="h-5 w-5 text-indigo-500" />
                                {editingSalary ? "Update Compensation" : "Compensation Setup"}
                            </DialogTitle>
                            <DialogDescription className="text-slate-500 font-medium">
                                {editingSalary 
                                    ? `Modify existing rates for ${editingEmployee?.name || "employee"}.` 
                                    : "Configure Monthly, Hourly, or Daily rates for one or multiple employees."}
                            </DialogDescription>
                        </DialogHeader>

                        <form onSubmit={handleSubmit} className="p-8 space-y-6">
                            {/* Company Selection */}
                            {!editingSalary && (
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-sm font-bold text-slate-700 flex items-center gap-2">
                                            <Building2 className="h-4 w-4 text-slate-400" />
                                            Company (optional)
                                        </Label>
                                        {selectedCompany && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedCompany(null)
                                                    setApplyToAll(false)
                                                }}
                                                className="text-xs font-semibold text-indigo-600 hover:underline"
                                            >
                                                Show all companies
                                            </button>
                                        )}
                                    </div>
                                    <InfiniteScrollSelect
                                        value={selectedCompany?.id}
                                        onValueChange={(val, item: CompanyListItem) => {
                                            setSelectedCompany({ id: val, name: item.name });
                                            // Default to the whole company, unless employees were already picked by hand
                                            setApplyToAll(selectedEmployeeIds.length === 0);
                                        }}
                                        items={allCompanies}
                                        loadMore={fetchNextCompanies}
                                        hasNextPage={!!hasMoreCompanies}
                                        isFetchingNextPage={isFetchingMoreCompanies}
                                        isLoading={isCompaniesLoading}
                                        getLabel={(item: CompanyListItem) => `${item.name}`}
                                        getValue={(item: CompanyListItem) => item._id}
                                        placeholder="All companies"
                                        onSearchChange={setCompanySearchTerm}
                                        className="h-12 rounded-xl border-slate-200"
                                    />
                                </div>
                            )}

                            {/* Whole company or chosen employees */}
                            {!editingSalary && selectedCompany && (
                                <div className="space-y-3">
                                    <Label className="text-sm font-bold text-slate-700">Apply To</Label>
                                    <div className="flex p-1 bg-slate-100 rounded-2xl w-full gap-1">
                                        {[
                                            { all: true, label: "All employees" },
                                            { all: false, label: "Selected employees" },
                                        ].map((option) => (
                                            <button
                                                key={option.label}
                                                type="button"
                                                aria-pressed={applyToAll === option.all}
                                                onClick={() => setApplyToAll(option.all)}
                                                className={cn(
                                                    "flex-1 py-2.5 rounded-xl text-xs font-bold transition-all duration-200",
                                                    applyToAll === option.all
                                                        ? "bg-white text-indigo-600 shadow-sm"
                                                        : "text-slate-500 hover:text-slate-700"
                                                )}
                                            >
                                                {option.label}
                                            </button>
                                        ))}
                                    </div>
                                    {isWholeCompany && (
                                        <p className="text-xs font-medium text-slate-600">
                                            {isCountFetching
                                                ? "Counting employees..."
                                                : companyEmployeeCount
                                                    ? `Applies to all ${companyEmployeeCount} employees of ${selectedCompany.name}. Salaries already set will be replaced.`
                                                    : `No employees found in ${selectedCompany.name}.`}
                                        </p>
                                    )}
                                </div>
                            )}

                            {/* Employee Selection */}
                            {!isWholeCompany && (
                            <div className="space-y-3">
                                {editingSalary ? (
                                    <>
                                        <Label className="text-sm font-bold text-slate-700 flex items-center gap-2">
                                            <User className="h-4 w-4 text-slate-400" />
                                            Employee
                                        </Label>
                                        <div className="flex items-center gap-3 h-12 px-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-sm font-medium">
                                            <User className="h-4 w-4 text-indigo-500 shrink-0" />
                                            <span className="font-semibold text-slate-800">{editingEmployee?.name}</span>
                                            {editingEmployee?.employeeId && (
                                                <span className="font-mono text-xs bg-slate-200/70 text-slate-600 px-2 py-0.5 rounded-md font-bold">
                                                    {editingEmployee.employeeId}
                                                </span>
                                            )}
                                            <span className="ml-auto text-[11px] text-indigo-600 font-semibold uppercase tracking-wider">
                                                Editing
                                            </span>
                                        </div>
                                        <p className="text-[10px] text-indigo-500 font-bold uppercase italic mt-1">
                                            Employee cannot be changed during update.
                                        </p>
                                    </>
                                ) : (
                                    <>
                                        <div className="flex items-center justify-between">
                                            <Label className="text-sm font-bold text-slate-700 flex items-center gap-2">
                                                <User className="h-4 w-4 text-slate-400" />
                                                Select Employee(s)
                                            </Label>
                                            {selectedEmployeeIds.length > 0 && (
                                                <span className="text-xs font-semibold text-indigo-600 bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 rounded-full">
                                                    {selectedEmployeeIds.length} selected
                                                </span>
                                            )}
                                        </div>
                                        <EmployeeMultiSelect
                                            companyId={selectedCompany?.id}
                                            values={selectedEmployeeIds}
                                            onValuesChange={(vals, emps) => {
                                                setSelectedEmployeeIds(vals)
                                                setSelectedEmployees(emps)
                                            }}
                                            colorTheme="indigo"
                                            placeholder={selectedCompany ? `Search employees in ${selectedCompany.name}...` : "Search employees in all companies..."}
                                            className="h-12 rounded-xl border-slate-200"
                                        />
                                    </>
                                )}
                            </div>
                            )}

                            {/* Salary Type Selection */}
                            <div className="space-y-3">
                                <Label className="text-sm font-bold text-slate-700">Salary Type</Label>
                                <div className="flex p-1 bg-slate-100 rounded-2xl w-full gap-1">
                                    {[
                                        { id: "monthly", label: "Monthly" },
                                        { id: "hourly", label: "Hourly" },
                                        { id: "daily", label: "Daily" },
                                    ].map((type) => (
                                        <button
                                            key={type.id}
                                            type="button"
                                            onClick={() => {
                                                setSalaryType(type.id as SalaryType)
                                                setRate("")
                                            }}
                                            className={cn(
                                                "flex-1 py-2.5 rounded-xl text-xs font-bold transition-all duration-200",
                                                salaryType === type.id
                                                    ? "bg-white text-indigo-600 shadow-sm"
                                                    : "text-slate-500 hover:text-slate-700"
                                            )}
                                        >
                                            {type.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Rate Input */}
                            <div className="space-y-3">
                                <Label htmlFor="rate" className="text-sm font-bold text-slate-700">
                                    {salaryType.charAt(0).toUpperCase() + salaryType.slice(1)} Rate
                                </Label>
                                <div className="relative group">
                                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold group-focus-within:text-indigo-500 transition-colors">
                                        ₹
                                    </div>
                                    <Input
                                        id="rate"
                                        type="number"
                                        min={0}
                                        placeholder={`Enter ${salaryType} rate...`}
                                        value={rate}
                                        onChange={(e) => setRate(e.target.value)}
                                        onWheel={(e) => e.currentTarget.blur()}
                                        className="pl-10 h-14 rounded-2xl border-slate-200 bg-white focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold text-lg [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Payroll Policy */}
                            <div className="space-y-3">
                                <Label htmlFor="payroll-policy" className="text-sm font-bold text-slate-700 flex items-center gap-2">
                                    <FileText className="h-4 w-4 text-slate-400" />
                                    Payroll Policy
                                </Label>
                                <Select value={policyChoice} onValueChange={(v) => v && setPolicyChoice(v)}>
                                    <SelectTrigger id="payroll-policy" className="w-full h-12 rounded-xl border-slate-200">
                                        <SelectValue placeholder={isPoliciesLoading ? "Loading policies..." : "Select policy"} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {!editingSalary && (
                                            <SelectItem value={KEEP_POLICY}>Keep current policy</SelectItem>
                                        )}
                                        <SelectItem value={NO_POLICY}>No policy</SelectItem>
                                        {policies.map((p) => (
                                            <SelectItem key={p._id} value={p._id}>{p.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {selectedPolicy && (
                                    <PayrollPolicyDetails
                                        policy={selectedPolicy}
                                        salaryType={salaryType}
                                        rate={Number(rate) || 0}
                                    />
                                )}
                            </div>

                            <Button
                                type="submit"
                                disabled={
                                    (editingSalary ? !rate : !hasTarget || !rate) ||
                                    createSalaryMutation.isPending || 
                                    updateSalaryMutation.isPending
                                }
                                className="w-full h-14 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-md shadow-lg shadow-indigo-600/20 transition-all active:scale-95 gap-2"
                            >
                                {createSalaryMutation.isPending || updateSalaryMutation.isPending ? (
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                ) : (
                                    <Save className="h-5 w-5" />
                                )}
                                {createSalaryMutation.isPending || updateSalaryMutation.isPending 
                                    ? "Saving..." 
                                    : (editingSalary 
                                        ? "Update Compensation" 
                                        : isWholeCompany
                                            ? `Save for All Employees${companyEmployeeCount ? ` (${companyEmployeeCount})` : ""}`
                                        : selectedEmployeeIds.length > 1
                                            ? `Save Compensation (${selectedEmployeeIds.length} Employees)`
                                            : "Save Compensation")}
                            </Button>
                        </form>
                    </DialogContent>
                </Dialog>
                </div>
            </div>

            {/* Salary List Table */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                        <Banknote className="h-5 w-5 text-indigo-500" />
                        Salary Configurations
                    </h2>
                </div>

                <SalaryTable
                    data={salaryListData?.data || []}
                    isLoading={isSalaryLoading}
                    pagination={pagination}
                    onPaginationChange={setPagination}
                    totalItems={salaryListData?.pagination?.total}
                    search={search}
                    onSearchChange={handleSearchChange}
                    onDelete={handleDelete}
                    onEdit={handleEdit}
                />
            </div>

            <CalculateAllSalaryDialog
                open={calculateAllOpen}
                onOpenChange={setCalculateAllOpen}
            />
        </div>
    )
}