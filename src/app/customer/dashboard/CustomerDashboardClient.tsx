"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { MIN_DEPOSIT, BALANCE_CAP } from "@/lib/constants"

interface Purchase {
  id: string
  amountPaid: string
  createdAt: string
  article: { title: string; url: string }
  partner: { websiteName: string }
}

interface Props {
  user: { id: string; name: string; email: string; balance: string }
  initialPurchases: Purchase[]
}

export default function CustomerDashboardClient({ user, initialPurchases }: Props) {
  const router = useRouter()
  const [balance, setBalance] = useState(user.balance)
  const [showDepositModal, setShowDepositModal] = useState(false)
  const [purchases, setPurchases] = useState(initialPurchases)
  const [activeTab, setActiveTab] = useState<"overview" | "history">("overview")

  async function handleLogout() {
    await fetch("/api/auth/customer/logout", { method: "POST" })
    router.push("/")
  }

  async function refreshPurchases() {
    const res = await fetch("/api/customer/purchases?limit=20")
    const data = await res.json()
    if (data.purchases) setPurchases(data.purchases)
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <Link href="/" className="text-lg font-bold text-gray-900">ArticlePass</Link>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-500">Hello, {user.name}</span>
            <button
              onClick={handleLogout}
              className="text-sm text-gray-500 hover:text-gray-900"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8">
        {/* Balance card */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm text-gray-500 mb-1">Account balance</p>
              <p className="text-4xl font-bold text-gray-900">${balance}</p>
              <p className="text-xs text-gray-400 mt-1">Maximum balance: ${BALANCE_CAP}</p>
            </div>
            <button
              onClick={() => setShowDepositModal(true)}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
            >
              Add funds
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-6 bg-gray-100 rounded-lg p-1 w-fit">
          <button
            onClick={() => setActiveTab("overview")}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              activeTab === "overview" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Overview
          </button>
          <button
            onClick={() => { setActiveTab("history"); refreshPurchases() }}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              activeTab === "history" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Purchase history
          </button>
        </div>

        {activeTab === "overview" && (
          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="font-semibold text-gray-900 mb-4">Account details</h2>
              <dl className="space-y-3">
                <div>
                  <dt className="text-xs text-gray-500">Name</dt>
                  <dd className="text-sm text-gray-900">{user.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Email</dt>
                  <dd className="text-sm text-gray-900">{user.email}</dd>
                </div>
                <div>
                  <dt className="text-xs text-gray-500">Customer ID</dt>
                  <dd className="text-xs text-gray-400 font-mono">{user.id}</dd>
                </div>
              </dl>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="font-semibold text-gray-900 mb-4">Recent purchases</h2>
              {purchases.length === 0 ? (
                <p className="text-sm text-gray-400">No purchases yet.</p>
              ) : (
                <ul className="space-y-3">
                  {purchases.slice(0, 5).map((p) => (
                    <li key={p.id} className="text-sm">
                      <a
                        href={p.article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline line-clamp-1 font-medium"
                      >
                        {p.article.title}
                      </a>
                      <p className="text-gray-400 text-xs">
                        {p.partner.websiteName} · ${p.amountPaid} ·{" "}
                        {new Date(p.createdAt).toLocaleDateString()}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              {purchases.length > 0 && (
                <button
                  onClick={() => { setActiveTab("history"); refreshPurchases() }}
                  className="mt-3 text-xs text-blue-600 hover:underline"
                >
                  View all purchases
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === "history" && (
          <div className="bg-white rounded-xl border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-100">
              <h2 className="font-semibold text-gray-900">Purchase history</h2>
            </div>
            {purchases.length === 0 ? (
              <p className="text-sm text-gray-400 px-6 py-8 text-center">No purchases yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left">
                    <th className="px-6 py-3 text-xs font-medium text-gray-500">Article</th>
                    <th className="px-6 py-3 text-xs font-medium text-gray-500">Publisher</th>
                    <th className="px-6 py-3 text-xs font-medium text-gray-500 text-right">Amount</th>
                    <th className="px-6 py-3 text-xs font-medium text-gray-500 text-right">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((p) => (
                    <tr key={p.id} className="border-b border-gray-50 hover:bg-gray-50">
                      <td className="px-6 py-3">
                        <a
                          href={p.article.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:underline"
                        >
                          {p.article.title}
                        </a>
                      </td>
                      <td className="px-6 py-3 text-gray-500">{p.partner.websiteName}</td>
                      <td className="px-6 py-3 text-right font-mono text-gray-900">${p.amountPaid}</td>
                      <td className="px-6 py-3 text-right text-gray-400 text-xs">
                        {new Date(p.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </main>

      {/* Deposit Modal */}
      {showDepositModal && (
        <DepositModal
          balance={balance}
          onClose={() => setShowDepositModal(false)}
          onSuccess={(newBalance) => {
            setBalance(newBalance)
            setShowDepositModal(false)
          }}
        />
      )}
    </div>
  )
}

function DepositModal({
  balance,
  onClose,
  onSuccess,
}: {
  balance: string
  onClose: () => void
  onSuccess: (newBalance: string) => void
}) {
  const [method, setMethod] = useState<"CREDIT_CARD" | "BANK_ACCOUNT">("CREDIT_CARD")
  const [amount, setAmount] = useState("")
  const [last4, setLast4] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  const maxAllowed = Math.max(0, Math.round((BALANCE_CAP - parseFloat(balance || "0")) * 100) / 100)

  async function handleDeposit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setLoading(true)
    try {
      const res = await fetch("/api/customer/deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: parseFloat(amount), method, last4 }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? "Deposit failed")
      } else {
        onSuccess(data.newBalance)
      }
    } catch {
      setError("Something went wrong. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-900 text-lg">Add funds</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">×</button>
        </div>

        <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4">
          Demo mode — no real payment is processed. Balance capped at ${BALANCE_CAP}.
        </p>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3 mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleDeposit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Payment method</label>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setMethod("CREDIT_CARD")}
                className={`flex-1 py-2 px-3 text-sm rounded-lg border transition-colors ${
                  method === "CREDIT_CARD"
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-300 text-gray-600 hover:border-gray-400"
                }`}
              >
                Credit card
              </button>
              <button
                type="button"
                onClick={() => setMethod("BANK_ACCOUNT")}
                className={`flex-1 py-2 px-3 text-sm rounded-lg border transition-colors ${
                  method === "BANK_ACCOUNT"
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-300 text-gray-600 hover:border-gray-400"
                }`}
              >
                Bank account
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {method === "CREDIT_CARD" ? "Last 4 digits of card" : "Last 4 digits of account"}
            </label>
            <input
              type="text"
              value={last4}
              onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
              required
              pattern="\d{4}"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono tracking-widest"
              placeholder="1234"
              maxLength={4}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Amount (up to ${maxAllowed.toFixed(2)})
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                min={MIN_DEPOSIT}
                max={maxAllowed}
                step="0.01"
                className="w-full border border-gray-300 rounded-lg pl-7 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="0.01"
              />
            </div>
            <p className="text-xs text-gray-400 mt-1">
              Current balance: ${balance} / Cap: ${BALANCE_CAP}
            </p>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 border border-gray-300 text-gray-700 py-2 rounded-lg text-sm font-medium hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || maxAllowed <= 0}
              className="flex-1 bg-blue-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? "Processing…" : "Add funds"}
            </button>
          </div>

          {maxAllowed <= 0 && (
            <p className="text-xs text-center text-gray-500">
              Your balance is at or near the $200 cap. No more deposits allowed until you spend some.
            </p>
          )}
        </form>
      </div>
    </div>
  )
}
