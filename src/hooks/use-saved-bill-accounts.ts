"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { docCenterService } from "@/services/doc-center-service"
import { QUERY_KEYS } from "@/constants/query-keys"

interface SavedBillAccount {
  _id?: string
  name: string
  number: string
}

interface StoredBillAccounts {
  names: string[]
  numbers: string[]
  accounts: SavedBillAccount[]
}

const STORAGE_KEY = "saved-bill-account-values"
const LEGACY_STORAGE_KEY = "saved-bill-accounts"
const SAVED_ACCOUNTS_QUERY_KEY = ["doc-center", "saved-accounts"] as const

const normalizeValues = (values: unknown) => {
  if (!Array.isArray(values)) return []
  return Array.from(
    new Set(
      values
        .filter((value): value is string => typeof value === "string")
        .map((value) => value.trim())
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b))
}

function readLocalAccountsForMigration(): {
  names: string[]
  accounts: Array<{ name: string; number?: string }>
} | null {
  if (typeof window === "undefined") return null
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}")
    const legacy = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) || "[]")

    const names: string[] = Array.isArray(parsed?.names) ? parsed.names : []
    const accounts: Array<{ name: string; number?: string }> = Array.isArray(parsed?.accounts)
      ? parsed.accounts
      : []

    if (Array.isArray(legacy)) {
      legacy.forEach((item: { name?: unknown; number?: unknown }) => {
        if (typeof item?.name === "string" && item.name.trim()) {
          names.push(item.name.trim())
          accounts.push({
            name: item.name.trim(),
            number: typeof item?.number === "string" ? item.number.trim() : undefined,
          })
        }
      })
    }

    const cleanNames = normalizeValues(names)
    if (cleanNames.length === 0 && accounts.length === 0) return null
    return { names: cleanNames, accounts }
  } catch {
    return null
  }
}

export function useSavedBillAccounts() {
  const queryClient = useQueryClient()
  const migratedRef = React.useRef(false)

  const { data } = useQuery<StoredBillAccounts>({
    queryKey: SAVED_ACCOUNTS_QUERY_KEY,
    queryFn: async () => {
      const res = await docCenterService.getSavedBillAccounts()
      return {
        names: res.names || [],
        numbers: res.numbers || [],
        accounts: res.accounts || [],
      }
    },
  })

  // One-time migration of any previously localStorage-only accounts into MongoDB
  React.useEffect(() => {
    if (migratedRef.current) return
    migratedRef.current = true
    const localData = readLocalAccountsForMigration()
    if (!localData) return

    docCenterService
      .saveBillAccount(localData)
      .then((res) => {
        localStorage.removeItem(STORAGE_KEY)
        localStorage.removeItem(LEGACY_STORAGE_KEY)
        queryClient.setQueryData<StoredBillAccounts>(SAVED_ACCOUNTS_QUERY_KEY, {
          names: res.names || [],
          numbers: res.numbers || [],
          accounts: res.accounts || [],
        })
      })
      .catch(() => {
        migratedRef.current = false
      })
  }, [queryClient])

  const saveAccountMutation = useMutation({
    mutationFn: (payload: { name: string; number?: string }) =>
      docCenterService.saveBillAccount(payload),
    onSuccess: (res) => {
      queryClient.setQueryData<StoredBillAccounts>(SAVED_ACCOUNTS_QUERY_KEY, {
        names: res.names || [],
        numbers: res.numbers || [],
        accounts: res.accounts || [],
      })
    },
  })

  const renameNameMutation = useMutation({
    mutationFn: ({ oldName, newName }: { oldName: string; newName: string }) =>
      docCenterService.renameSavedBillAccountName(oldName, newName),
    onSuccess: (res) => {
      queryClient.setQueryData<StoredBillAccounts>(SAVED_ACCOUNTS_QUERY_KEY, {
        names: res.names || [],
        numbers: res.numbers || [],
        accounts: res.accounts || [],
      })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.docCenter.all })
    },
  })

  const deleteNameMutation = useMutation({
    mutationFn: (name: string) => docCenterService.deleteSavedBillAccountName(name),
    onSuccess: (res) => {
      queryClient.setQueryData<StoredBillAccounts>(SAVED_ACCOUNTS_QUERY_KEY, {
        names: res.names || [],
        numbers: res.numbers || [],
        accounts: res.accounts || [],
      })
    },
  })

  const renameNumberMutation = useMutation({
    mutationFn: ({
      accountName,
      oldNumber,
      newNumber,
    }: {
      accountName: string
      oldNumber: string
      newNumber: string
    }) => docCenterService.renameSavedBillAccountNumber(accountName, oldNumber, newNumber),
    onSuccess: (res) => {
      queryClient.setQueryData<StoredBillAccounts>(SAVED_ACCOUNTS_QUERY_KEY, {
        names: res.names || [],
        numbers: res.numbers || [],
        accounts: res.accounts || [],
      })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.docCenter.all })
    },
  })

  const deleteNumberMutation = useMutation({
    mutationFn: ({ accountName, number }: { accountName: string; number: string }) =>
      docCenterService.deleteSavedBillAccountNumber(accountName, number),
    onSuccess: (res) => {
      queryClient.setQueryData<StoredBillAccounts>(SAVED_ACCOUNTS_QUERY_KEY, {
        names: res.names || [],
        numbers: res.numbers || [],
        accounts: res.accounts || [],
      })
    },
  })

  const saveAccountName = React.useCallback(
    async (name: string) => {
      const normalized = name.trim()
      if (!normalized) return false
      try {
        await saveAccountMutation.mutateAsync({ name: normalized })
        return true
      } catch {
        return false
      }
    },
    [saveAccountMutation]
  )

  const saveAccountNumber = React.useCallback(
    async (number: string, accountName = "") => {
      const normalizedNumber = number.trim()
      const normalizedName = accountName.trim()
      if (!normalizedNumber || !normalizedName) return false
      try {
        await saveAccountMutation.mutateAsync({
          name: normalizedName,
          number: normalizedNumber,
        })
        return true
      } catch {
        return false
      }
    },
    [saveAccountMutation]
  )

  const saveAccount = React.useCallback(
    async (name: string, number: string) => {
      const normalizedName = name.trim()
      const normalizedNumber = number.trim()
      if (!normalizedName || !normalizedNumber) return false
      try {
        await saveAccountMutation.mutateAsync({
          name: normalizedName,
          number: normalizedNumber,
        })
        return true
      } catch {
        return false
      }
    },
    [saveAccountMutation]
  )

  const renameAccountName = React.useCallback(
    async (oldName: string, newName: string) => {
      const prev = oldName.trim()
      const next = newName.trim()
      if (!prev || !next) return false
      try {
        await renameNameMutation.mutateAsync({ oldName: prev, newName: next })
        return true
      } catch {
        return false
      }
    },
    [renameNameMutation]
  )

  const deleteAccountName = React.useCallback(
    async (name: string) => {
      const target = name.trim()
      if (!target) return false
      try {
        await deleteNameMutation.mutateAsync(target)
        return true
      } catch {
        return false
      }
    },
    [deleteNameMutation]
  )

  const renameAccountNumber = React.useCallback(
    async (accountName: string, oldNumber: string, newNumber: string) => {
      const prevNum = oldNumber.trim()
      const nextNum = newNumber.trim()
      if (!prevNum || !nextNum) return false
      try {
        await renameNumberMutation.mutateAsync({
          accountName: accountName.trim(),
          oldNumber: prevNum,
          newNumber: nextNum,
        })
        return true
      } catch {
        return false
      }
    },
    [renameNumberMutation]
  )

  const deleteAccountNumber = React.useCallback(
    async (accountName: string, number: string) => {
      const target = number.trim()
      if (!target) return false
      try {
        await deleteNumberMutation.mutateAsync({
          accountName: accountName.trim(),
          number: target,
        })
        return true
      } catch {
        return false
      }
    },
    [deleteNumberMutation]
  )

  const savedValues = data ?? { names: [], numbers: [], accounts: [] }

  const getAccountNumbers = React.useCallback(
    (name: string) =>
      normalizeValues(
        savedValues.accounts
          .filter(
            (account) =>
              account.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase()
          )
          .map((account) => account.number)
      ),
    [savedValues.accounts]
  )

  return {
    accountNames: savedValues.names,
    accountNumbers: savedValues.numbers,
    saveAccountName,
    saveAccountNumber,
    saveAccount,
    renameAccountName,
    deleteAccountName,
    renameAccountNumber,
    deleteAccountNumber,
    getAccountNumbers,
  }
}
