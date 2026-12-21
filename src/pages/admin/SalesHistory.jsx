import { useState, useEffect } from 'react'
import { Search, Calendar, Receipt as ReceiptIcon, Eye, Printer } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../../services/api'
import { confirmCashPayment, confirmTransferPayment, confirmPOSPayment, confirmDepositPayment } from '../../services/salesService'
import useAuthStore from '../../store/authStore'
import Receipt from '../../components/pos/Receipt'
import useOnlineStatus from '../../hooks/useOnlineStatus'
import { refreshTodaySalesCache, getTodaySalesOffline } from '../../services/offlineSync'

function SalesHistory() {
  const [sales, setSales] = useState([])
  const [branches, setBranches] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedBranch, setSelectedBranch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [viewingSale, setViewingSale] = useState(null)
  const [printSale, setPrintSale] = useState(null)
  const [confirmingSale, setConfirmingSale] = useState(null)
  const [paymentFilter, setPaymentFilter] = useState('')
  const { user, defaultBranchId } = useAuthStore()
  const isSuperAdmin = user?.role === 'super_admin'
  const canManage = user?.role === 'super_admin' || user?.role === 'admin'
  const { online } = useOnlineStatus()

  const fetchBranches = async () => {
    try {
      const res = await api.get('/api/branches')
      if (res.data.success) setBranches(res.data.data)
    } catch {
      // silent — branch filter just won't show options
    }
  }

  const fetchSales = async () => {
    setLoading(true)
    try {
      const branchToUse = isSuperAdmin ? selectedBranch : (user?.branch_id || defaultBranchId)

      if (!online) {
        const cached = await getTodaySalesOffline(branchToUse)
        setSales(cached)
        return
      }

      const params = {}
      if (branchToUse) params.branch = branchToUse
      if (dateFrom) params.from = dateFrom
      if (dateTo) params.to = `${dateTo}T23:59:59`
      if (paymentFilter) params.payment_status = paymentFilter

      const res = await api.get('/api/sales', { params })
      if (res.data.success) {
        setSales(res.data.data)
        refreshTodaySalesCache(branchToUse)
      }
    } catch {
      toast.error('Failed to load sales history')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (isSuperAdmin) fetchBranches()
  }, [])

  useEffect(() => {
    fetchSales()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBranch, dateFrom, dateTo, online, paymentFilter])

  const viewReceipt = async (saleId) => {
    try {
      const res = await api.get(`/api/sales/${saleId}/receipt`)
      if (res.data.success) setPrintSale(res.data.data)
    } catch {
      toast.error('Failed to load receipt')
    }
  }

  const handleVoid = async (sale) => {
    const code = sale.id?.slice(0, 8).toUpperCase()
    if (!window.confirm(`Void sale ${code} for ₦${Number(sale.total_amount).toLocaleString()}? The items will be put back in stock.`)) return
    try {
      const res = await api.put(`/api/sales/${sale.id}/void`)
      if (res.data.success) {
        toast.success('Sale voided')
        fetchSales()
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not void sale')
    }
  }

  const filteredSales = sales.filter((sale) => {
    if (!search) return true
    const q = search.toLowerCase()
    return (
      sale.id?.toLowerCase().includes(q) ||
      sale.users?.name?.toLowerCase().includes(q) ||
      sale.customers?.name?.toLowerCase().includes(q)
    )
  })

  const statusColor = (status) => {
    if (status === 'paid') return 'bg-green-50 text-green-600'
    if (status === 'pending') return 'bg-yellow-50 text-yellow-600'
    return 'bg-gray-100 text-gray-500'
  }

  const totalToday = filteredSales
    .filter((s) => s.status !== 'voided' && s.payment_status !== 'pending')
    .reduce((sum, s) => sum + Number(s.total_amount || 0), 0)

  return (
    <div className="space-y-4">

      {/* Header */}
      {!online && (
        <div className="bg-yellow-50 text-yellow-700 text-xs font-medium px-4 py-2 rounded-xl">
          Offline — showing today's sales only, including any of this device's unsynced sales
        </div>
      )}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-800">Sales History</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {filteredSales.length} sales · ₦{totalToday.toLocaleString()} total
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col md:flex-row gap-3">
        <div className="flex-1 relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by receipt no, cashier or customer"
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
          />
        </div>

        {isSuperAdmin && (
          <select
            value={selectedBranch}
            onChange={(e) => setSelectedBranch(e.target.value)}
            className="px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
          >
            <option value="">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        )}

        <div className="flex items-center gap-2">
          <Calendar size={16} className="text-gray-400" />
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
          />
          <span className="text-gray-400 text-sm">to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
          />
        </div>
      </div>

      <div className="flex gap-2">
        {[['', 'All'], ['pending', 'Pending payment'], ['paid', 'Paid']].map(([val, label]) => (
          <button
            key={val}
            onClick={() => setPaymentFilter(val)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              paymentFilter === val
                ? 'bg-green-600 text-white'
                : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Sales Table */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <span className="w-8 h-8 border-4 border-green-400 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filteredSales.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-16 text-center">
          <ReceiptIcon size={48} className="text-gray-200 mx-auto mb-3" />
          <p className="text-gray-400 font-medium">No sales found</p>
          <p className="text-gray-300 text-sm mt-1">Try adjusting your filters</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-left text-gray-500">
                <th className="px-4 py-3 font-medium">Receipt No</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Cashier</th>
                {isSuperAdmin && <th className="px-4 py-3 font-medium">Branch</th>}
                <th className="px-4 py-3 font-medium">Payment</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Total</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredSales.map((sale) => (
                <tr key={sale.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-800">
                    {sale.id?.slice(0, 8).toUpperCase()}
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    {new Date(sale.created_at).toLocaleString('en-NG', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{sale.users?.name || 'N/A'}</td>
                  {isSuperAdmin && (
                    <td className="px-4 py-3 text-gray-600">{sale.branches?.name || 'N/A'}</td>
                  )}
                  <td className="px-4 py-3 text-gray-600 capitalize">{sale.payment_method}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize ${
                      sale.status === 'voided' ? 'bg-red-50 text-red-600' : sale.payment_status === 'pending_sync' ? 'bg-orange-50 text-orange-600' : statusColor(sale.payment_status)
                    }`}>
                      {sale.status === 'voided' ? 'Voided' : sale.payment_status === 'pending_sync' ? 'Pending Sync' : sale.payment_status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-gray-800">
                    ₦{Number(sale.total_amount).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {canManage && sale.payment_status === 'pending' && sale.status !== 'voided' && (
                        <>
                          <button
                            onClick={() => setConfirmingSale(sale)}
                            className="px-2 py-1 text-xs font-semibold text-green-700 bg-green-50 hover:bg-green-100 rounded-lg transition"
                          >
                            Confirm payment
                          </button>
                          <button
                            onClick={() => handleVoid(sale)}
                            className="px-2 py-1 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition"
                          >
                            Void
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => setViewingSale(sale)}
                        className="p-1.5 text-blue-500 hover:bg-blue-50 rounded-lg transition"
                        title="View details"
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        onClick={() => viewReceipt(sale.id)}
                        className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg transition"
                        title="Reprint receipt"
                      >
                        <Printer size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Sale Detail Modal */}
      {viewingSale && (
        <SaleDetailModal sale={viewingSale} onClose={() => setViewingSale(null)} />
      )}

      {confirmingSale && (
        <ConfirmPaymentModal
          sale={confirmingSale}
          isSuperAdmin={isSuperAdmin}
          onClose={() => setConfirmingSale(null)}
          onDone={() => { setConfirmingSale(null); fetchSales() }}
        />
      )}

      {/* Receipt Reprint */}
      {printSale && (
        <Receipt sale={printSale} onClose={() => setPrintSale(null)} />
      )}

    </div>
  )
}

function ConfirmPaymentModal({ sale, isSuperAdmin, onClose, onDone }) {
  const isSplit = sale.payment_method === 'split'
  const payMethod = isSplit ? sale.payment_method_now : sale.payment_method
  const amountDue = isSplit
    ? Number(sale.amount_paid || 0)
    : Number(payMethod === 'deposit' ? (sale.deposit_amount_used || sale.total_amount) : sale.total_amount)

  const [received, setReceived] = useState(String(amountDue))
  const [saving, setSaving] = useState(false)

  const supported = ['cash', 'transfer', 'pos', 'deposit'].includes(payMethod) && amountDue > 0
  const cashTooLow = payMethod === 'cash' && !(Number(received) >= amountDue)

  const handleConfirm = async () => {
    setSaving(true)
    try {
      let res
      if (payMethod === 'cash') res = await confirmCashPayment(sale.id, Number(received))
      else if (payMethod === 'transfer') res = await confirmTransferPayment(sale.id)
      else if (payMethod === 'pos') res = await confirmPOSPayment(sale.id)
      else res = await confirmDepositPayment(sale.id, amountDue, isSuperAdmin ? sale.branch_id : undefined)

      if (res.success) {
        toast.success('Payment confirmed')
        onDone()
      } else {
        toast.error(res.message || 'Could not confirm payment')
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not confirm payment')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-gray-800">
            Confirm payment · #{sale.id?.slice(0, 8).toUpperCase()}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">✕</button>
        </div>

        {!supported ? (
          <p className="text-sm text-gray-500 mb-4">This sale can't be confirmed from here.</p>
        ) : (
          <div className="space-y-3 mb-4">
            <div className="bg-green-50 rounded-xl p-4 text-center">
              <p className="text-xs text-gray-500 mb-1">
                To confirm now · <span className="capitalize">{payMethod}</span>
              </p>
              <p className="text-2xl font-bold text-green-600">₦{amountDue.toLocaleString()}</p>
              {isSplit && (
                <p className="text-xs text-gray-500 mt-1">
                  The rest of ₦{Number(sale.total_amount).toLocaleString()} is already on the customer's credit.
                </p>
              )}
            </div>

            {payMethod === 'cash' && (
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Amount received (₦)</label>
                <input
                  type="number"
                  value={received}
                  onChange={(e) => setReceived(e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-400"
                />
                {cashTooLow && (
                  <p className="text-xs text-red-600 mt-1">That is less than the amount due.</p>
                )}
              </div>
            )}

            {payMethod === 'deposit' && (
              <p className="text-sm text-gray-600">
                ₦{amountDue.toLocaleString()} will be taken from {sale.customers?.name || 'the customer'}'s deposit.
              </p>
            )}

            <p className="text-xs text-yellow-700 bg-yellow-50 rounded-xl px-3 py-2">
              Only confirm if the money was really received. If it wasn't, close this and void the sale instead.
            </p>
          </div>
        )}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50 transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!supported || cashTooLow || saving}
            className="flex-1 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-xl text-sm font-semibold transition disabled:opacity-50"
          >
            {saving ? 'Confirming...' : 'Confirm payment'}
          </button>
        </div>
      </div>
    </div>
  )
}

function SaleDetailModal({ sale, onClose }) {
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[85vh] overflow-y-auto p-6">

        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-gray-800">
            Sale #{sale.id?.slice(0, 8).toUpperCase()}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">✕</button>
        </div>

        <div className="space-y-1 text-sm mb-4">
          <div className="flex justify-between">
            <span className="text-gray-500">Date</span>
            <span className="font-medium text-gray-800">
              {new Date(sale.created_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Cashier</span>
            <span className="font-medium text-gray-800">{sale.users?.name || 'N/A'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Branch</span>
            <span className="font-medium text-gray-800">{sale.branches?.name || 'N/A'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Payment Method</span>
            <span className="font-medium text-gray-800 capitalize">{sale.payment_method}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Status</span>
            <span className="font-medium text-gray-800 capitalize">{sale.payment_status}</span>
          </div>
        </div>

        <div className="border-t border-gray-100 pt-4">
          <p className="text-sm font-semibold text-gray-700 mb-2">Items</p>
          <div className="space-y-2">
            {sale.items?.map((item, i) => (
              <div key={i} className="flex justify-between text-sm">
                <div>
                  <p className="text-gray-800">{item.products?.name}</p>
                  <p className="text-gray-400 text-xs">
                    {item.quantity} {item.products?.unit_of_measurement} × ₦{Number(item.unit_price).toLocaleString()}
                  </p>
                </div>
                <span className="font-medium text-gray-800">
                  ₦{Number(item.subtotal).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-gray-100 mt-4 pt-4 flex justify-between font-bold text-gray-800">
          <span>Total</span>
          <span>₦{Number(sale.total_amount).toLocaleString()}</span>
        </div>

      </div>
    </div>
  )
}

export default SalesHistory