"use client"

import * as React from "react"
import { useForm, Control, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { 
  CloudUpload, 
  X,
  Loader2, 
  Plus, 
  Zap, 
  Building2, 
  Calendar as CalendarIcon, 
  Gauge,
  Calculator
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { useUpdateDocMutation, useUploadDocMutation } from "@/hooks/queries/use-doc-center"
import { useSavedBillAccounts } from "@/hooks/use-saved-bill-accounts"
import { SavedAccountField } from "./saved-account-field"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { addMonths, differenceInCalendarDays, differenceInMonths, format, parseISO, isValid } from "date-fns"
import { ElectricityBillMetadata } from "@/types/electricity-bill"

const electricityBillSchema = z.object({
  accountName: z.string().min(1, "Account name is required"),
  accountNumber: z.string().min(1, "Account number is required"),
  billFrom: z.string().optional(),
  billTo: z.string().optional(),
  months: z.string().optional().refine(v => !v || parseFloat(v) >= 0, "Cannot be negative"),
  connectedLoad: z.string().optional().refine(v => !v || parseFloat(v) >= 0, "Cannot be negative"),
  contractDemand: z.string().optional().refine(v => !v || parseFloat(v) >= 0, "Cannot be negative"),
  billPeriod: z.string().optional(),
  unitKwh: z.string().optional().refine(v => !v || parseFloat(v) >= 0, "Cannot be negative"),
  unitKvah: z.string().optional().refine(v => !v || parseFloat(v) >= 0, "Cannot be negative"),
  kwhKvahRatio: z.string().optional(),
  totalAmount: z.string().optional().refine(v => !v || parseFloat(v) >= 0, "Cannot be negative"),
  adjPrevBill: z.string().optional().refine(v => !v || parseFloat(v) >= 0, "Cannot be negative"),
  acdInt: z.string().optional().refine(v => !v || parseFloat(v) >= 0, "Cannot be negative"),
  acd: z.string().optional().refine(v => !v || parseFloat(v) >= 0, "Cannot be negative"),
  lastAcd: z.string().optional().refine(v => !v || parseFloat(v) >= 0, "Cannot be negative"),
  paidAmount: z.string().optional().refine(v => !v || parseFloat(v) >= 0, "Cannot be negative"),
  dueDate: z.string().optional(),
  paidUnitRate: z.string().optional().refine(v => !v || parseFloat(v) >= 0, "Cannot be negative"),
  remarks: z.string().optional(),
  files: z.array(z.instanceof(File)).optional(),
})

type ElectricityBillFormValues = z.infer<typeof electricityBillSchema>

interface ElectricityBillFormDialogProps {
  trigger?: React.ReactNode
  defaultAccountName?: string
  defaultAccountNumber?: string
  initialData?: ElectricityBillMetadata
  recordId?: string
}

const inputClass = "rounded-xl border border-slate-200 focus-visible:ring-blue-500 h-11 font-medium text-sm transition-all"
const labelClass = "text-xs font-bold text-slate-500 uppercase tracking-tight mb-1"

const blockNegativeKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
  if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault()
}

function SectionTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="flex items-center gap-2 pb-2 border-b border-slate-100 mb-5 mt-2">
      <span className="text-blue-500">{icon}</span>
      <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest">{title}</h3>
    </div>
  )
}

function ChargeField({
  name,
  label,
  control,
  highlight,
  disabled,
  prefix = "₹",
  suffix,
  allowNegative,
  readOnly,
}: {
  name: keyof ElectricityBillFormValues
  label: string
  control: Control<ElectricityBillFormValues>
  highlight?: "blue" | "green" | "amber" | "yellow"
  disabled?: boolean
  prefix?: string
  suffix?: string
  allowNegative?: boolean
  readOnly?: boolean
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel className={cn(labelClass, disabled && "opacity-50")}>{label}</FormLabel>
          <FormControl>
            <div className="relative">
              {prefix && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">{prefix}</span>}
              <Input
                type="number"
                step="0.0001"
                {...(allowNegative ? {} : { min: "0", onKeyDown: blockNegativeKeys })}
                placeholder="0.00"
                {...field}
                disabled={disabled}
                readOnly={readOnly}
                value={(field.value as string) ?? ""}
                className={cn(
                  inputClass,
                  prefix && "pl-7",
                  suffix && "pr-8",
                  highlight === "blue" && "bg-blue-50/50 border-blue-200 text-blue-700 font-bold",
                  highlight === "green" && "bg-emerald-50/50 border-emerald-200 text-emerald-700 font-bold",
                  highlight === "amber" && "bg-amber-50/50 border-amber-200 text-amber-700 font-bold",
                  highlight === "yellow" && "bg-yellow-50/50 border-yellow-200 text-yellow-700 font-bold"
                )}
              />
              {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">{suffix}</span>}
            </div>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function DatePickerField({
  name,
  label,
  control,
  placeholder = "Pick a date",
  className,
  disabled,
}: {
  name: keyof ElectricityBillFormValues
  label: string
  control: Control<ElectricityBillFormValues>
  placeholder?: string
  className?: string
  disabled?: boolean
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="flex flex-col">
          <FormLabel className={cn(labelClass, disabled && "opacity-50")}>{label}</FormLabel>
          <Popover>
            <PopoverTrigger asChild>
              <FormControl>
                <Button
                  variant={"outline"}
                  disabled={disabled}
                  className={cn(
                    "w-full pl-3 text-left font-normal h-11 rounded-xl border-slate-200 bg-white hover:bg-slate-50 transition-colors",
                    !field.value && "text-muted-foreground",
                    className
                  )}
                >
                  {field.value && isValid(parseISO(field.value as string)) ? (
                    format(parseISO(field.value as string), "PPP")
                  ) : (
                    <span className="text-sm">{placeholder}</span>
                  )}
                  <CalendarIcon className="ml-auto h-4 w-4 text-slate-400" />
                </Button>
              </FormControl>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                captionLayout="dropdown"
                selected={field.value && isValid(parseISO(field.value as string)) ? parseISO(field.value as string) : undefined}
                onSelect={(date) => field.onChange(date ? format(date, "yyyy-MM-dd") : "")}
                startMonth={new Date(2000, 0)}
                endMonth={new Date(new Date().getFullYear() + 5, 0)}
                initialFocus
              />
            </PopoverContent>
          </Popover>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

const safeParse = (val: string | number | undefined | null) => {
  if (val === undefined || val === null || val === "") return 0;
  const parsed = parseFloat(String(val))
  return Math.max(0, isNaN(parsed) ? 0 : parsed)
}

export function ElectricityBillFormDialog({
  trigger,
  defaultAccountName = "",
  defaultAccountNumber = "",
  initialData,
  recordId,
}: ElectricityBillFormDialogProps) {
  const [open, setOpen] = React.useState(false)
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const uploadMutation = useUploadDocMutation()
  const updateMutation = useUpdateDocMutation()
  const isEditing = Boolean(recordId)
  const {
    accountNames,
    saveAccountName,
    saveAccount,
    renameAccountName,
    deleteAccountName,
    renameAccountNumber,
    deleteAccountNumber,
    getAccountNumbers,
  } = useSavedBillAccounts()

  const form = useForm<ElectricityBillFormValues>({
    resolver: zodResolver(electricityBillSchema),
    defaultValues: {
      accountName: initialData?.accountName || defaultAccountName,
      accountNumber: initialData?.accountNumber || defaultAccountNumber,
      billFrom: isEditing ? String(initialData?.billFrom ?? "") : "",
      billTo: isEditing ? String(initialData?.billTo ?? "") : "",
      months: isEditing ? String(initialData?.months ?? "") : "",
      connectedLoad: isEditing ? String(initialData?.connectedLoad ?? "") : "",
      contractDemand: isEditing ? String(initialData?.contractDemand ?? "") : "",
      billPeriod: isEditing ? String(initialData?.billPeriod ?? "") : "",
      unitKwh: isEditing ? String(initialData?.unitKwh ?? "") : "",
      unitKvah: isEditing ? String(initialData?.unitKvah ?? "") : "",
      kwhKvahRatio: isEditing ? String(initialData?.kwhKvahRatio ?? "") : "",
      totalAmount: isEditing ? String(initialData?.totalAmount ?? "") : "",
      adjPrevBill: isEditing ? String(initialData?.adjPrevBill ?? "") : "",
      acdInt: isEditing ? String(initialData?.acdInt ?? "") : "",
      // For "Add Next Bill", carry the previous entry's ACD into both fields.
      // Existing bills retain their individually saved ACD values when edited.
      acd: isEditing
        ? String(initialData?.acd ?? "")
        : String(initialData?.acd ?? initialData?.lastAcd ?? ""),
      lastAcd: isEditing
        ? String(initialData?.lastAcd ?? "")
        : String(initialData?.acd ?? initialData?.lastAcd ?? ""),
      paidAmount: isEditing ? String(initialData?.paidAmount ?? "") : "",
      dueDate: isEditing ? String(initialData?.dueDate ?? "") : "",
      paidUnitRate: isEditing ? String(initialData?.paidUnitRate ?? "") : "",
      remarks: isEditing ? String(initialData?.remarks ?? "") : "",
      files: [],
    },
  })

  const watchedAccountName = useWatch({ control: form.control, name: "accountName" })
  const watchedBillFrom = useWatch({ control: form.control, name: "billFrom" })
  const watchedBillTo = useWatch({ control: form.control, name: "billTo" })
  const watchedUnitKwh = useWatch({ control: form.control, name: "unitKwh" })
  const watchedUnitKvah = useWatch({ control: form.control, name: "unitKvah" })
  const watchedTotal = useWatch({ control: form.control, name: "totalAmount" })
  const watchedBilledUnits = Math.max(safeParse(watchedUnitKwh), safeParse(watchedUnitKvah))
  const watchedFiles = useWatch({ control: form.control, name: "files" })
  const selectedFiles = watchedFiles ?? []

  const linkedAccountNumbers = getAccountNumbers(watchedAccountName || "")

  // Count complete calendar months, then convert remaining days using
  // 30 days = 1 month. Examples: 29 Aug to 29 Sep = 1 month;
  // 29 Aug to 18 Nov = 2 months + 20/30 = 2.67 months.
  React.useEffect(() => {
    if (!watchedBillFrom || !watchedBillTo) {
      form.setValue("months", "", { shouldDirty: false })
      return
    }

    const from = parseISO(watchedBillFrom)
    const to = parseISO(watchedBillTo)
    if (!isValid(from) || !isValid(to) || to < from) {
      form.setValue("months", "", { shouldDirty: false })
      return
    }

    const completeMonths = differenceInMonths(to, from)
    const completeMonthsEnd = addMonths(from, completeMonths)
    const remainingDays = differenceInCalendarDays(to, completeMonthsEnd)
    const months = completeMonths + remainingDays / 30
    form.setValue("months", String(Number(months.toFixed(2))), { shouldDirty: false })
  }, [watchedBillFrom, watchedBillTo, form])

  // Auto-calculate kWh/kVAh Ratio
  React.useEffect(() => {
    const kwh = safeParse(watchedUnitKwh)
    const kvah = safeParse(watchedUnitKvah)
    if (kwh > 0 && kvah > 0) {
      form.setValue("kwhKvahRatio", ((kwh / kvah) * 100).toFixed(2))
    }
  }, [watchedUnitKwh, watchedUnitKvah, form])

  // Default Actual Paid to Total Amount, but preserve a user's manual override.
  React.useEffect(() => {
    if (isEditing && initialData?.paidAmount !== undefined) return
    if (!form.getFieldState("paidAmount").isDirty) {
      form.setValue("paidAmount", watchedTotal || "", { shouldDirty: false })
    }
  }, [watchedTotal, form, isEditing, initialData?.paidAmount])

  // Auto-calculate Unit Price Actual
  React.useEffect(() => {
    const kwh = safeParse(watchedUnitKwh)
    const kvah = safeParse(watchedUnitKvah)
    const total = safeParse(watchedTotal)
    const billedUnits = Math.max(kwh, kvah)
    form.setValue(
      "paidUnitRate",
      billedUnits > 0 && total > 0 ? (total / billedUnits).toFixed(2) : "",
      { shouldDirty: false }
    )
  }, [watchedUnitKwh, watchedUnitKvah, watchedTotal, form])

  const onSubmit = async (values: ElectricityBillFormValues) => {
    try {
      const { files, accountName: acctName, accountNumber, ...restMeta } = values
      const title = `Electricity Bill – ${acctName} – ${values.billFrom ? `${values.billFrom} to ${values.billTo || ""}` : new Date().toLocaleDateString("en-IN")}`
      const data = {
        title,
        documentType: "Electricity",
        files: files || [],
        metadata: { ...restMeta, accountName: acctName, accountNumber },
      }
      if (recordId) {
        await updateMutation.mutateAsync({ id: recordId, data })
      } else {
        await uploadMutation.mutateAsync(data)
      }
      await saveAccount(acctName, accountNumber)
      toast.success(recordId ? "Electricity bill updated!" : "Electricity bill saved!")
      setOpen(false)
      form.reset(recordId ? values : undefined)
    } catch {
      toast.error("Failed to save bill")
    }
  }

  const saveDropdownValue = async (
    value: string,
    save: (value: string) => Promise<boolean>,
    label: string
  ) => {
    if (await save(value)) toast.success(`${label} saved`)
    else toast.error(`Failed to save ${label.toLowerCase()}`)
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newFiles = Array.from(event.target.files || [])
    if (newFiles.length === 0) return
    form.setValue("files", [...selectedFiles, ...newFiles])
    event.target.value = ""
  }

  const removeFile = (index: number) => {
    form.setValue("files", selectedFiles.filter((_, fileIndex) => fileIndex !== index))
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="bg-yellow-600 hover:bg-yellow-700 text-white rounded-xl font-bold shadow-lg shadow-yellow-500/20">
            <Plus className="mr-2 h-4 w-4" />
            Add Electricity Bill
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-[900px] p-0 max-h-[95vh] overflow-hidden flex flex-col rounded-2xl border-none shadow-2xl">
        <div className="bg-slate-900 px-8 py-6">
          <DialogHeader>
            <DialogTitle className="text-white flex items-center gap-2 text-xl font-black">
              <Zap className="h-5 w-5 text-yellow-400" />
              {isEditing ? "Edit Electricity Bill" : "Electricity Bill Entry"}
            </DialogTitle>
          </DialogHeader>
        </div>

        <div className="overflow-y-auto flex-1 bg-white">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="px-8 py-8 space-y-10">
              <section>
                <SectionTitle icon={<Building2 className="h-4 w-4" />} title="Account Info" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField control={form.control} name="accountName" render={({ field }) => (
                    <FormItem>
                      <FormLabel className={labelClass}>Account Name *</FormLabel>
                      <SavedAccountField
                        value={field.value ?? ""}
                        options={accountNames}
                        placeholder="e.g. Main Office"
                        inputClassName={inputClass}
                        onChange={(value) => {
                          field.onChange(value)
                          const numbers = getAccountNumbers(value)
                          form.setValue("accountNumber", numbers.length === 1 ? numbers[0] : "", {
                            shouldValidate: false,
                          })
                          form.clearErrors("accountNumber")
                        }}
                        onSave={(value) => saveDropdownValue(value, saveAccountName, "Account name")}
                        onEdit={async (oldValue, newValue) => {
                          if (await renameAccountName(oldValue, newValue)) {
                            toast.success("Account name updated")
                          } else {
                            toast.error("Failed to update account name")
                          }
                        }}
                        onDelete={async (value) => {
                          if (await deleteAccountName(value)) {
                            form.setValue("accountNumber", "", { shouldValidate: false })
                            toast.success("Account name deleted")
                          } else {
                            toast.error("Failed to delete account name")
                          }
                        }}
                      />
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="accountNumber" render={({ field }) => (
                    <FormItem>
                      <FormLabel className={labelClass}>Account Number *</FormLabel>
                      <SavedAccountField
                        value={field.value ?? ""}
                        options={linkedAccountNumbers}
                        placeholder="e.g. AC-0012"
                        inputClassName={inputClass}
                        disabled={!watchedAccountName?.trim()}
                        onChange={field.onChange}
                        onSave={async (value) => {
                          if (await saveAccount(watchedAccountName || "", value)) {
                            toast.success("Account number saved")
                          } else {
                            toast.error("Select or enter an account name first")
                          }
                        }}
                        onEdit={async (oldValue, newValue) => {
                          if (await renameAccountNumber(watchedAccountName || "", oldValue, newValue)) {
                            toast.success("Account number updated")
                          } else {
                            toast.error("Failed to update account number")
                          }
                        }}
                        onDelete={async (value) => {
                          if (await deleteAccountNumber(watchedAccountName || "", value)) {
                            toast.success("Account number deleted")
                          } else {
                            toast.error("Failed to delete account number")
                          }
                        }}
                      />
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
              </section>

              <section>
                <SectionTitle icon={<CalendarIcon className="h-4 w-4" />} title="Dates & Period" />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <DatePickerField control={form.control} name="billFrom" label="Bill From" />
                  <DatePickerField control={form.control} name="billTo" label="Bill To" />
                  <FormField control={form.control} name="months" render={({ field }) => (
                    <FormItem>
                      <FormLabel className={labelClass}>Months</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="0"
                          placeholder="1"
                          readOnly
                          onKeyDown={blockNegativeKeys}
                          {...field}
                          className={inputClass}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
              </section>

              <section>
                <SectionTitle icon={<Gauge className="h-4 w-4" />} title="Consumption Details" />
                
                {/* kWh Row */}
                <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/30 mb-6">
                  <div className="mb-3 flex items-center gap-2">
                    <div className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">kWh Readings</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <ChargeField control={form.control} name="unitKwh" label="Unit (kWh)" prefix="" highlight="blue" />
                  </div>
                </div>

                {/* kVAh Row */}
                <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/30">
                  <div className="mb-3 flex items-center gap-2">
                    <div className="h-1.5 w-1.5 rounded-full bg-yellow-500" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">kVAh Readings</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <ChargeField control={form.control} name="unitKvah" label="Unit (kVAh)" prefix="" highlight="yellow" />
                    <div className="space-y-1">
                      <ChargeField control={form.control} name="kwhKvahRatio" label="kWh/kVAh Ratio (Power Factor)" prefix="" suffix="%" highlight="blue" />
                      {(watchedUnitKwh && watchedUnitKvah) && (
                        <p className="text-[10px] font-bold text-blue-500 italic px-1">
                          ({watchedUnitKwh} / {watchedUnitKvah}) × 100 = {((safeParse(watchedUnitKwh) / safeParse(watchedUnitKvah)) * 100).toFixed(2)}%
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              <section className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
                <SectionTitle icon={<Calculator className="h-4 w-4" />} title="Summary & ACD" />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                  <ChargeField control={form.control} name="acdInt" label="ACD Int" />
                  <ChargeField control={form.control} name="acd" label="ACD" />
                  <ChargeField control={form.control} name="lastAcd" label="Last ACD" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                  <ChargeField control={form.control} name="totalAmount" label="Total Amount" highlight="blue" />
                  <ChargeField control={form.control} name="paidAmount" label="Actual Paid" highlight="green" />
                  <DatePickerField control={form.control} name="dueDate" label="Due Date" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                   <div className="space-y-1">
                     <ChargeField control={form.control} name="paidUnitRate" label="Unit Price Actual" prefix="₹" readOnly />
                     {(watchedBilledUnits > 0 && safeParse(watchedTotal) > 0) && (
                       <p className="text-[10px] font-bold text-slate-500 italic px-1">
                         ({watchedTotal} / max({watchedUnitKwh || 0}, {watchedUnitKvah || 0})) = {(safeParse(watchedTotal) / watchedBilledUnits).toFixed(2)}
                       </p>
                     )}
                   </div>
                </div>
              </section>

              <section>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                  <div>
                    <FormLabel className={labelClass}>Attach Document</FormLabel>
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      accept=".pdf,.jpg,.jpeg,.png"
                      multiple
                      onChange={handleFileChange}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full border-2 border-dashed border-slate-200 rounded-xl p-6 text-center hover:bg-slate-50 transition-colors"
                    >
                      <CloudUpload className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-tight">Click to upload bill</span>
                    </button>
                    {selectedFiles.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {selectedFiles.map((file, index) => (
                          <div key={`${file.name}-${index}`} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg text-xs font-bold text-slate-600 border border-slate-100">
                            <span className="truncate flex-1">{file.name}</span>
                            <Button type="button" variant="ghost" size="icon" className="h-6 w-6 text-slate-400 hover:text-rose-500" onClick={() => removeFile(index)}>
                              <X className="h-3 w-3" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <FormField
                    control={form.control}
                    name="remarks"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className={labelClass}>Remarks / Notes</FormLabel>
                        <FormControl>
                          <textarea
                            placeholder="Add notes..."
                            {...field}
                            value={field.value ?? ""}
                            className="w-full h-[120px] rounded-xl border border-slate-200 p-4 text-sm font-medium focus:ring-1 focus:ring-blue-500 outline-none resize-none"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </section>

              <div className="pt-6 border-t border-slate-100 flex justify-end gap-3">
                <Button type="button" variant="ghost" onClick={() => setOpen(false)} className="rounded-xl font-bold">Cancel</Button>
                <Button type="submit" disabled={uploadMutation.isPending || updateMutation.isPending} className="bg-slate-900 hover:bg-slate-800 text-white px-8 rounded-xl font-bold">
                  {(uploadMutation.isPending || updateMutation.isPending) ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CloudUpload className="mr-2 h-4 w-4" />}
                  {isEditing ? "Update Bill" : "Save Bill Record"}
                </Button>
              </div>
            </form>
          </Form>
        </div>
      </DialogContent>
    </Dialog>
  )
}
