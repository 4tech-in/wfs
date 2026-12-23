"use client"

import * as React from "react"
import { Check, Pencil, Plus, Save, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

interface SavedAccountFieldProps {
  value: string
  options: string[]
  placeholder: string
  inputClassName?: string
  disabled?: boolean
  onChange: (value: string) => void
  onSave: (value: string) => Promise<void> | void
  onEdit?: (oldValue: string, newValue: string) => Promise<void> | void
  onDelete?: (value: string) => Promise<void> | void
}

export function SavedAccountField({
  value,
  options,
  placeholder,
  inputClassName,
  disabled = false,
  onChange,
  onSave,
  onEdit,
  onDelete,
}: SavedAccountFieldProps) {
  const [isAdding, setIsAdding] = React.useState(() => Boolean(value) && !options.includes(value))
  const [editingForValue, setEditingForValue] = React.useState<string | null>(null)
  const [confirmingDeleteForValue, setConfirmingDeleteForValue] = React.useState<string | null>(null)
  const [draftValue, setDraftValue] = React.useState(value)

  const [isSaving, setIsSaving] = React.useState(false)

  const isSavedSelected = Boolean(value) && options.includes(value)
  const showInput = isAdding && !isSavedSelected
  const isEditing = isSavedSelected && editingForValue === value
  const isConfirmingDelete = isSavedSelected && confirmingDeleteForValue === value

  const commitEdit = async () => {
    const trimmed = draftValue.trim()
    if (!trimmed || isSaving) return
    setIsSaving(true)
    try {
      await onEdit?.(value, trimmed)
      onChange(trimmed)
      setEditingForValue(null)
    } finally {
      setIsSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (isSaving) return
    setIsSaving(true)
    try {
      await onDelete?.(value)
      onChange("")
      setConfirmingDeleteForValue(null)
    } finally {
      setIsSaving(false)
    }
  }

  const commitAdd = async () => {
    if (!value.trim() || isSaving) return
    setIsSaving(true)
    try {
      await onSave(value)
      setIsAdding(false)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <select
          disabled={disabled || isEditing}
          value={showInput ? "__add__" : value}
          onChange={(event) => {
            setEditingForValue(null)
            setConfirmingDeleteForValue(null)
            if (event.target.value === "__add__") {
              onChange("")
              setIsAdding(true)
              return
            }
            onChange(event.target.value)
            setIsAdding(false)
          }}
          className={cn(inputClassName, "w-full bg-white px-3 flex-1 min-w-0")}
        >
          <option value="">Select saved value</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
          <option value="__add__">＋ Add new...</option>
        </select>

        {isSavedSelected && !disabled && !isEditing && (
          <>
            {onEdit && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                title="Edit saved value"
                className="h-11 w-11 shrink-0 rounded-xl border-slate-200 text-slate-600 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200"
                onClick={() => {
                  setConfirmingDeleteForValue(null)
                  setDraftValue(value)
                  setEditingForValue(value)
                }}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            )}
            {onDelete && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                title="Delete saved value"
                className="h-11 w-11 shrink-0 rounded-xl border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200"
                onClick={() => {
                  setEditingForValue(null)
                  setConfirmingDeleteForValue((prev) => (prev === value ? null : value))
                }}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </>
        )}
      </div>

      {isEditing && (
        <div className="flex gap-2">
          <Input
            autoFocus
            disabled={disabled}
            value={draftValue}
            placeholder={placeholder}
            onChange={(event) => setDraftValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault()
                commitEdit()
              } else if (event.key === "Escape") {
                event.preventDefault()
                setEditingForValue(null)
                setDraftValue(value)
              }
            }}
            className={inputClassName}
          />
          <Button
            type="button"
            disabled={disabled || isSaving || !draftValue.trim()}
            variant="outline"
            size="icon"
            title="Save changes"
            className="h-11 w-11 shrink-0 rounded-xl border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
            onClick={commitEdit}
          >
            <Check className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            title="Cancel edit"
            className="h-11 w-11 shrink-0 rounded-xl border-slate-200 text-slate-500 hover:bg-slate-100"
            onClick={() => {
              setEditingForValue(null)
              setDraftValue(value)
            }}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {isConfirmingDelete && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs">
          <span className="font-semibold text-rose-700 truncate">
            Delete &ldquo;{value}&rdquo;?
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="sm"
              disabled={isSaving}
              className="h-7 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              onClick={confirmDelete}
            >
              Delete
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2.5 rounded-lg text-slate-600 hover:bg-white text-xs font-bold"
              onClick={() => setConfirmingDeleteForValue(null)}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {showInput && (
        <div className="flex gap-2">
          <Input
            autoFocus
            disabled={disabled}
            value={value}
            placeholder={placeholder}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && value.trim()) {
                event.preventDefault()
                void commitAdd()
              }
            }}
            className={inputClassName}
          />
          <Button
            type="button"
            disabled={disabled || isSaving}
            variant="outline"
            size="icon"
            title="Save value"
            className="h-11 w-11 shrink-0 rounded-xl"
            onClick={() => void commitAdd()}
          >
            {value.trim() ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            title="Cancel"
            className="h-11 w-11 shrink-0 rounded-xl border-slate-200 text-slate-500 hover:bg-slate-100"
            onClick={() => {
              onChange("")
              setIsAdding(false)
            }}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  )
}
