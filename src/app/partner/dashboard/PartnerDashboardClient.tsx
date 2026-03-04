"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"

interface Article {
  id: string
  url: string
  title: string
  price: string
  isActive: boolean
  createdAt: string
  purchaseCount: number
}

interface Purchase {
  id: string
  amountPaid: string
  createdAt: string
  article: { title: string; url: string }
}

interface Analytics {
  totalRevenue: string
  totalPurchases: number
  topArticlesByRevenue: { id: string; title: string; url: string; revenue: string; purchaseCount: number }[]
  topArticlesByPurchases: { id: string; title: string; url: string; revenue: string; purchaseCount: number }[]
  revenueByDay: { date: string; revenue: string; purchases: number }[]
}

interface Payout {
  id: string
  amount: string
  status: string
  paidAt: string | null
  createdAt: string
}

interface Props {
  partner: {
    id: string
    name: string
    email: string
    websiteName: string
    websiteUrl: string
    apiKey: string
    balance: string
  }
  initialArticles: Article[]
}

type Tab = "articles" | "purchases" | "analytics" | "payouts" | "api"

export default function PartnerDashboardClient({ partner, initialArticles }: Props) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<Tab>("articles")
  const [articles, setArticles] = useState<Article[]>(initialArticles)
  const [purchases, setPurchases] = useState<Purchase[] | null>(null)
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [payouts, setPayouts] = useState<{ list: Payout[]; pendingBalance: string } | null>(null)
  const [balance, setBalance] = useState(partner.balance)
  const [apiKeyCopied, setApiKeyCopied] = useState(false)
  const [showAddArticle, setShowAddArticle] = useState(false)

  async function handleLogout() {
    await fetch("/api/auth/partner/logout", { method: "POST" })
    router.push("/")
  }

  async function loadPurchases() {
    if (purchases !== null) return
    const res = await fetch("/api/partner/purchases?limit=50")
    const data = await res.json()
    setPurchases(data.purchases ?? [])
  }

  async function loadAnalytics() {
    if (analytics !== null) return
    const res = await fetch("/api/partner/analytics")
    const data = await res.json()
    setAnalytics(data)
  }

  async function loadPayouts() {
    const res = await fetch("/api/partner/payouts")
    const data = await res.json()
    setPayouts({ list: data.payouts ?? [], pendingBalance: data.pendingBalance ?? "0.00" })
    setBalance(data.pendingBalance ?? balance)
  }

  function switchTab(tab: Tab) {
    setActiveTab(tab)
    if (tab === "purchases") loadPurchases()
    if (tab === "analytics") loadAnalytics()
    if (tab === "payouts") loadPayouts()
  }

  async function copyApiKey() {
    await navigator.clipboard.writeText(partner.apiKey)
    setApiKeyCopied(true)
    setTimeout(() => setApiKeyCopied(false), 2000)
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-lg font-bold text-gray-900">ArticlePass</Link>
            <span className="text-gray-300">|</span>
            <span className="text-sm text-gray-600">{partner.websiteName}</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-500">
              Balance: <strong className="text-gray-900">${balance}</strong>
            </span>
            <button
              onClick={handleLogout}
              className="text-sm text-gray-500 hover:text-gray-900"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* Tabs */}
        <div className="flex gap-1 mb-6 bg-gray-100 rounded-lg p-1 w-fit overflow-x-auto">
          {(["articles", "purchases", "analytics", "payouts", "api"] as Tab[]).map((tab) => (
            <button
              key={tab}
              onClick={() => switchTab(tab)}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === tab
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {tab === "api" ? "API Key" : tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        {/* Articles Tab */}
        {activeTab === "articles" && (
          <ArticlesTab
            articles={articles}
            setArticles={setArticles}
            showAdd={showAddArticle}
            setShowAdd={setShowAddArticle}
          />
        )}

        {/* Purchases Tab */}
        {activeTab === "purchases" && (
          <div className="bg-white rounded-xl border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-100">
              <h2 className="font-semibold text-gray-900">Purchase history</h2>
            </div>
            {purchases === null ? (
              <p className="text-sm text-gray-400 px-6 py-8 text-center">Loading…</p>
            ) : purchases.length === 0 ? (
              <p className="text-sm text-gray-400 px-6 py-8 text-center">No purchases yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left">
                    <th className="px-6 py-3 text-xs font-medium text-gray-500">Article</th>
                    <th className="px-6 py-3 text-xs font-medium text-gray-500 text-right">Amount</th>
                    <th className="px-6 py-3 text-xs font-medium text-gray-500 text-right">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((p) => (
                    <tr key={p.id} className="border-b border-gray-50 hover:bg-gray-50">
                      <td className="px-6 py-3">
                        <a href={p.article.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                          {p.article.title}
                        </a>
                      </td>
                      <td className="px-6 py-3 text-right font-mono">${p.amountPaid}</td>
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

        {/* Analytics Tab */}
        {activeTab === "analytics" && (
          <div className="space-y-6">
            {analytics === null ? (
              <p className="text-sm text-gray-400">Loading…</p>
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="bg-white rounded-xl border border-gray-200 p-5">
                    <p className="text-xs text-gray-500 mb-1">Total revenue</p>
                    <p className="text-2xl font-bold text-gray-900">${analytics.totalRevenue}</p>
                  </div>
                  <div className="bg-white rounded-xl border border-gray-200 p-5">
                    <p className="text-xs text-gray-500 mb-1">Total purchases</p>
                    <p className="text-2xl font-bold text-gray-900">{analytics.totalPurchases}</p>
                  </div>
                  <div className="bg-white rounded-xl border border-gray-200 p-5">
                    <p className="text-xs text-gray-500 mb-1">Active articles</p>
                    <p className="text-2xl font-bold text-gray-900">
                      {articles.filter((a) => a.isActive).length}
                    </p>
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-6">
                  <div className="bg-white rounded-xl border border-gray-200 p-5">
                    <h3 className="font-semibold text-gray-900 mb-3 text-sm">Top articles by revenue</h3>
                    {analytics.topArticlesByRevenue.length === 0 ? (
                      <p className="text-xs text-gray-400">No data yet.</p>
                    ) : (
                      <ol className="space-y-2">
                        {analytics.topArticlesByRevenue.map((a, i) => (
                          <li key={a.id} className="flex items-start gap-2 text-sm">
                            <span className="text-gray-400 text-xs mt-0.5 w-4">{i + 1}.</span>
                            <div className="flex-1 min-w-0">
                              <a href={a.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline text-xs line-clamp-1">
                                {a.title}
                              </a>
                              <p className="text-xs text-gray-400">${a.revenue} · {a.purchaseCount} purchases</p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                  <div className="bg-white rounded-xl border border-gray-200 p-5">
                    <h3 className="font-semibold text-gray-900 mb-3 text-sm">Top articles by purchases</h3>
                    {analytics.topArticlesByPurchases.length === 0 ? (
                      <p className="text-xs text-gray-400">No data yet.</p>
                    ) : (
                      <ol className="space-y-2">
                        {analytics.topArticlesByPurchases.map((a, i) => (
                          <li key={a.id} className="flex items-start gap-2 text-sm">
                            <span className="text-gray-400 text-xs mt-0.5 w-4">{i + 1}.</span>
                            <div className="flex-1 min-w-0">
                              <a href={a.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline text-xs line-clamp-1">
                                {a.title}
                              </a>
                              <p className="text-xs text-gray-400">{a.purchaseCount} purchases · ${a.revenue}</p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-gray-200 p-5">
                  <h3 className="font-semibold text-gray-900 mb-4 text-sm">Revenue — last 30 days</h3>
                  <div className="flex items-end gap-1 h-24">
                    {analytics.revenueByDay.map((d) => {
                      const maxRev = Math.max(...analytics.revenueByDay.map((x) => parseFloat(x.revenue)), 0.01)
                      const height = (parseFloat(d.revenue) / maxRev) * 100
                      return (
                        <div
                          key={d.date}
                          title={`${d.date}: $${d.revenue} (${d.purchases} purchases)`}
                          className="flex-1 bg-emerald-400 rounded-t-sm min-h-[1px] transition-all hover:bg-emerald-500"
                          style={{ height: `${Math.max(height, 2)}%` }}
                        />
                      )
                    })}
                  </div>
                  <div className="flex justify-between text-xs text-gray-400 mt-1">
                    <span>{analytics.revenueByDay[0]?.date}</span>
                    <span>{analytics.revenueByDay[analytics.revenueByDay.length - 1]?.date}</span>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Payouts Tab */}
        {activeTab === "payouts" && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-gray-500">Pending balance</p>
                  <p className="text-3xl font-bold text-gray-900">${balance}</p>
                  <p className="text-xs text-gray-400 mt-1">
                    Payouts are processed automatically on the 1st of each month.
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-500">Next payout</p>
                  <p className="text-sm font-medium text-gray-900">
                    {(() => {
                      const now = new Date()
                      const next = new Date(now.getFullYear(), now.getMonth() + 1, 1)
                      return next.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })
                    })()}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200">
              <div className="px-6 py-4 border-b border-gray-100">
                <h2 className="font-semibold text-gray-900">Payout history</h2>
              </div>
              {payouts === null ? (
                <p className="text-sm text-gray-400 px-6 py-8 text-center">Loading…</p>
              ) : payouts.list.length === 0 ? (
                <p className="text-sm text-gray-400 px-6 py-8 text-center">No payouts yet.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 text-left">
                      <th className="px-6 py-3 text-xs font-medium text-gray-500">Date</th>
                      <th className="px-6 py-3 text-xs font-medium text-gray-500 text-right">Amount</th>
                      <th className="px-6 py-3 text-xs font-medium text-gray-500 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payouts.list.map((p) => (
                      <tr key={p.id} className="border-b border-gray-50">
                        <td className="px-6 py-3 text-gray-500 text-xs">
                          {new Date(p.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-3 text-right font-mono">${p.amount}</td>
                        <td className="px-6 py-3 text-right">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                              p.status === "PAID"
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-yellow-100 text-yellow-700"
                            }`}
                          >
                            {p.status === "PAID" ? "Paid" : "Pending"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* API Key Tab */}
        {activeTab === "api" && (
          <div className="space-y-6 max-w-2xl">
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="font-semibold text-gray-900 mb-1">Your API key</h2>
              <p className="text-sm text-gray-500 mb-4">
                Use this key to authenticate your server when calling the ArticlePass API.
                Keep it secret — treat it like a password.
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 bg-gray-100 rounded-lg px-3 py-2 text-xs font-mono text-gray-800 break-all">
                  {partner.apiKey}
                </code>
                <button
                  onClick={copyApiKey}
                  className="border border-gray-300 text-gray-600 px-3 py-2 rounded-lg text-xs font-medium hover:bg-gray-50 whitespace-nowrap"
                >
                  {apiKeyCopied ? "Copied!" : "Copy"}
                </button>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="font-semibold text-gray-900 mb-4">API reference</h2>
              <div className="space-y-6 text-sm">
                <div>
                  <p className="font-medium text-gray-800 mb-1">
                    <span className="bg-green-100 text-green-700 px-1.5 py-0.5 rounded text-xs font-mono mr-2">POST</span>
                    /api/v1/articles
                  </p>
                  <p className="text-gray-500 text-xs mb-2">Add an article URL to your catalog.</p>
                  <pre className="bg-gray-900 text-green-400 text-xs rounded-lg p-3 overflow-x-auto whitespace-pre">{`Authorization: Bearer ${partner.apiKey}
Content-Type: application/json

{
  "url": "https://yoursite.com/article/123",
  "title": "Article headline here",
  "price": 1.99
}`}</pre>
                </div>

                <div>
                  <p className="font-medium text-gray-800 mb-1">
                    <span className="bg-red-100 text-red-700 px-1.5 py-0.5 rounded text-xs font-mono mr-2">DELETE</span>
                    /api/v1/articles/:id
                  </p>
                  <p className="text-gray-500 text-xs mb-2">Deactivate an article (soft delete).</p>
                  <pre className="bg-gray-900 text-green-400 text-xs rounded-lg p-3 overflow-x-auto whitespace-pre">{`Authorization: Bearer ${partner.apiKey}

Response: { "success": true }`}</pre>
                </div>

                <div>
                  <p className="font-medium text-gray-800 mb-1">
                    <span className="bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded text-xs font-mono mr-2">GET</span>
                    /api/v1/entitlement
                  </p>
                  <p className="text-gray-500 text-xs mb-2">
                    Check if a reader has purchased access to an article. Call this from your server when a reader tries to view a paywalled article.
                  </p>
                  <pre className="bg-gray-900 text-green-400 text-xs rounded-lg p-3 overflow-x-auto whitespace-pre">{`GET /api/v1/entitlement?customerId=USER_ID&url=ARTICLE_URL
Authorization: Bearer ${partner.apiKey}

// If entitled:
{ "entitled": true, "articleId": "..." }

// If not entitled:
{ "entitled": false, "articleId": "...", "price": "1.99" }`}</pre>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="font-semibold text-gray-900 mb-2">Account details</h2>
              <dl className="space-y-2 text-sm">
                <div className="flex gap-4">
                  <dt className="text-gray-500 w-28">Name</dt>
                  <dd className="text-gray-900">{partner.name}</dd>
                </div>
                <div className="flex gap-4">
                  <dt className="text-gray-500 w-28">Email</dt>
                  <dd className="text-gray-900">{partner.email}</dd>
                </div>
                <div className="flex gap-4">
                  <dt className="text-gray-500 w-28">Publication</dt>
                  <dd className="text-gray-900">{partner.websiteName}</dd>
                </div>
                <div className="flex gap-4">
                  <dt className="text-gray-500 w-28">Website</dt>
                  <dd>
                    <a href={partner.websiteUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                      {partner.websiteUrl}
                    </a>
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        )}
      </main>

      {showAddArticle && (
        <AddArticleModal
          onClose={() => setShowAddArticle(false)}
          onAdded={(article) => {
            setArticles((prev) => [article, ...prev])
            setShowAddArticle(false)
            setAnalytics(null) // reset analytics cache
          }}
        />
      )}
    </div>
  )
}

function ArticlesTab({
  articles,
  setArticles,
  showAdd,
  setShowAdd,
}: {
  articles: Article[]
  setArticles: React.Dispatch<React.SetStateAction<Article[]>>
  showAdd: boolean
  setShowAdd: (v: boolean) => void
}) {
  const [editingId, setEditingId] = useState<string | null>(null)

  async function toggleActive(article: Article) {
    const res = await fetch(`/api/partner/articles/${article.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !article.isActive }),
    })
    if (res.ok) {
      setArticles((prev) =>
        prev.map((a) => (a.id === article.id ? { ...a, isActive: !a.isActive } : a))
      )
    }
  }

  async function deleteArticle(id: string) {
    if (!confirm("Deactivate this article? Existing purchases will not be affected.")) return
    const res = await fetch(`/api/partner/articles/${id}`, { method: "DELETE" })
    if (res.ok) {
      setArticles((prev) => prev.map((a) => (a.id === id ? { ...a, isActive: false } : a)))
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-gray-900">Articles</h2>
        <button
          onClick={() => setShowAdd(true)}
          className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors"
        >
          + Add article
        </button>
      </div>

      {articles.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
          <p className="text-gray-400 text-sm mb-4">No articles added yet.</p>
          <button
            onClick={() => setShowAdd(true)}
            className="bg-emerald-600 text-white px-6 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700"
          >
            Add your first article
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-left">
                <th className="px-6 py-3 text-xs font-medium text-gray-500">Article</th>
                <th className="px-6 py-3 text-xs font-medium text-gray-500 text-right">Price</th>
                <th className="px-6 py-3 text-xs font-medium text-gray-500 text-right">Purchases</th>
                <th className="px-6 py-3 text-xs font-medium text-gray-500 text-right">Status</th>
                <th className="px-6 py-3 text-xs font-medium text-gray-500 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {articles.map((a) => (
                <tr key={a.id} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="px-6 py-3 max-w-xs">
                    {editingId === a.id ? (
                      <EditArticleRow
                        article={a}
                        onSave={(updated) => {
                          setArticles((prev) => prev.map((x) => (x.id === a.id ? { ...x, ...updated } : x)))
                          setEditingId(null)
                        }}
                        onCancel={() => setEditingId(null)}
                      />
                    ) : (
                      <>
                        <a href={a.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline line-clamp-1">
                          {a.title}
                        </a>
                        <p className="text-xs text-gray-400 truncate">{a.url}</p>
                      </>
                    )}
                  </td>
                  {editingId !== a.id && (
                    <>
                      <td className="px-6 py-3 text-right font-mono">${a.price}</td>
                      <td className="px-6 py-3 text-right text-gray-500">{a.purchaseCount}</td>
                      <td className="px-6 py-3 text-right">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                          a.isActive ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-500"
                        }`}>
                          {a.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-6 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => setEditingId(a.id)}
                            className="text-xs text-gray-500 hover:text-gray-900 border border-gray-200 px-2 py-0.5 rounded"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => toggleActive(a)}
                            className="text-xs text-gray-500 hover:text-gray-900 border border-gray-200 px-2 py-0.5 rounded"
                          >
                            {a.isActive ? "Disable" : "Enable"}
                          </button>
                          {a.isActive && (
                            <button
                              onClick={() => deleteArticle(a.id)}
                              className="text-xs text-red-500 hover:text-red-700 border border-red-200 px-2 py-0.5 rounded"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function EditArticleRow({
  article,
  onSave,
  onCancel,
}: {
  article: Article
  onSave: (updated: Partial<Article>) => void
  onCancel: () => void
}) {
  const [title, setTitle] = useState(article.title)
  const [price, setPrice] = useState(article.price)
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    const res = await fetch(`/api/partner/articles/${article.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, price: parseFloat(price) }),
    })
    const data = await res.json()
    setSaving(false)
    if (res.ok) {
      onSave({ title: data.article.title, price: data.article.price })
    }
  }

  return (
    <div className="flex items-center gap-2 col-span-5 py-1">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="flex-1 border border-gray-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
      />
      <div className="relative w-20">
        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs">$</span>
        <input
          type="number"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="w-full border border-gray-300 rounded pl-5 pr-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
          step="0.01"
          min="0.01"
        />
      </div>
      <button
        onClick={save}
        disabled={saving}
        className="text-xs bg-emerald-600 text-white px-2 py-1 rounded hover:bg-emerald-700 disabled:opacity-50"
      >
        Save
      </button>
      <button onClick={onCancel} className="text-xs text-gray-500 hover:text-gray-700 px-2 py-1">
        Cancel
      </button>
    </div>
  )
}

function AddArticleModal({
  onClose,
  onAdded,
}: {
  onClose: () => void
  onAdded: (article: Article) => void
}) {
  const [form, setForm] = useState({ url: "", title: "", price: "" })
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setLoading(true)
    try {
      const res = await fetch("/api/partner/articles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: form.url, title: form.title, price: parseFloat(form.price) }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? "Failed to add article")
      } else {
        onAdded({ ...data.article, purchaseCount: 0 })
      }
    } catch {
      setError("Something went wrong.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-900">Add article</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">×</button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3 mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Article URL</label>
            <input
              type="url"
              value={form.url}
              onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
              required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              placeholder="https://yoursite.com/article/..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Article title</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              placeholder="My article headline"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Price (USD)</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
              <input
                type="number"
                value={form.price}
                onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                required
                min="0.01"
                max="999.99"
                step="0.01"
                className="w-full border border-gray-300 rounded-lg pl-7 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                placeholder="1.99"
              />
            </div>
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
              disabled={loading}
              className="flex-1 bg-emerald-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors"
            >
              {loading ? "Adding…" : "Add article"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
