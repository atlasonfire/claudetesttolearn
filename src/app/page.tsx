import Link from "next/link"

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Nav */}
      <nav className="border-b border-gray-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <span className="text-xl font-bold text-gray-900">ArticlePass</span>
          <div className="flex gap-4">
            <Link href="/customer/login" className="text-sm text-gray-600 hover:text-gray-900 font-medium">
              Reader Login
            </Link>
            <Link href="/partner/login" className="text-sm text-gray-600 hover:text-gray-900 font-medium">
              Publisher Login
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="px-6 py-24 text-center">
        <div className="max-w-3xl mx-auto">
          <h1 className="text-5xl font-bold text-gray-900 mb-6 leading-tight">
            Read any article.<br />Pay only for what you read.
          </h1>
          <p className="text-xl text-gray-500 mb-10">
            ArticlePass lets you deposit a small amount and spend it unlocking individual articles
            from premium news and science publications — no subscriptions, no waste.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/customer/register"
              className="bg-blue-600 text-white px-8 py-3 rounded-lg font-semibold text-lg hover:bg-blue-700 transition-colors"
            >
              Get Started as a Reader
            </Link>
            <Link
              href="/partner/register"
              className="border border-gray-300 text-gray-700 px-8 py-3 rounded-lg font-semibold text-lg hover:bg-gray-50 transition-colors"
            >
              Join as a Publisher
            </Link>
          </div>
        </div>
      </section>

      {/* How it works — Readers */}
      <section className="bg-gray-50 px-6 py-20">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-gray-900 text-center mb-12">How it works for readers</h2>
          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-white rounded-xl p-6 shadow-sm">
              <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-bold text-lg mb-4">1</div>
              <h3 className="font-semibold text-gray-900 mb-2">Create a free account</h3>
              <p className="text-gray-500 text-sm">Sign up in seconds with just your name and email.</p>
            </div>
            <div className="bg-white rounded-xl p-6 shadow-sm">
              <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-bold text-lg mb-4">2</div>
              <h3 className="font-semibold text-gray-900 mb-2">Add funds to your account</h3>
              <p className="text-gray-500 text-sm">
                Deposit $5–$20 at a time by credit card or bank account. Your balance is capped at $200.
              </p>
            </div>
            <div className="bg-white rounded-xl p-6 shadow-sm">
              <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-bold text-lg mb-4">3</div>
              <h3 className="font-semibold text-gray-900 mb-2">Unlock articles instantly</h3>
              <p className="text-gray-500 text-sm">
                Pay per article on partner sites. Permanent access — purchase once, read anytime.
              </p>
            </div>
          </div>
          <div className="text-center mt-10">
            <Link
              href="/customer/register"
              className="bg-blue-600 text-white px-8 py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors"
            >
              Create a Reader Account
            </Link>
          </div>
        </div>
      </section>

      {/* How it works — Publishers */}
      <section className="px-6 py-20">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-gray-900 text-center mb-12">
            For publishers &amp; news websites
          </h2>
          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-gray-50 rounded-xl p-6">
              <div className="w-10 h-10 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600 font-bold text-lg mb-4">1</div>
              <h3 className="font-semibold text-gray-900 mb-2">Register your publication</h3>
              <p className="text-gray-500 text-sm">Create a partner account and get your API key.</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-6">
              <div className="w-10 h-10 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600 font-bold text-lg mb-4">2</div>
              <h3 className="font-semibold text-gray-900 mb-2">Add article URLs and prices</h3>
              <p className="text-gray-500 text-sm">
                Upload article URLs with custom prices via our dashboard or REST API.
              </p>
            </div>
            <div className="bg-gray-50 rounded-xl p-6">
              <div className="w-10 h-10 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600 font-bold text-lg mb-4">3</div>
              <h3 className="font-semibold text-gray-900 mb-2">Earn and request payouts</h3>
              <p className="text-gray-500 text-sm">
                Track purchases and analytics in real time. Request payouts whenever you&#39;re ready.
              </p>
            </div>
          </div>
          <div className="mt-8 bg-gray-50 rounded-xl p-6 max-w-2xl mx-auto">
            <p className="text-sm text-gray-600 font-medium mb-2">Sample entitlement check</p>
            <pre className="bg-gray-900 text-green-400 text-xs rounded-lg p-4 overflow-x-auto whitespace-pre">
{`GET /api/v1/entitlement?customerId=usr_123&url=https://...
Authorization: Bearer your-api-key

{ "entitled": true, "articleId": "art_456" }`}
            </pre>
          </div>
          <div className="text-center mt-8">
            <Link
              href="/partner/register"
              className="border border-gray-900 text-gray-900 px-8 py-3 rounded-lg font-semibold hover:bg-gray-100 transition-colors"
            >
              Become a Publisher Partner
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-200 px-6 py-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <span className="text-sm text-gray-500">© 2026 ArticlePass. All rights reserved.</span>
          <div className="flex gap-6 text-sm text-gray-500">
            <Link href="/customer/login" className="hover:text-gray-900">Reader Login</Link>
            <Link href="/partner/login" className="hover:text-gray-900">Publisher Login</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
