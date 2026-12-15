"use client";
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Loader2,
  AlertCircle,
  Upload,
  UserPlus,
  Ticket,
  Search,
  Check,
  Trash2,
  X,
} from 'lucide-react';
import { parseAttendeeCsv } from './adminDefaults';

/**
 * Validates that a checkout redirect URL points strictly to Stripe's hosted checkout domain
 * before navigating (prevents Open Redirect findings under Rafter R-F0731).
 */
function isSafeStripeCheckoutUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'checkout.stripe.com' || parsed.hostname.endsWith('.stripe.com'))
    );
  } catch {
    return false;
  }
}

export default function LiveEventsCheckInSection({
  liveEventsForm,
  raffleBundlesForm,
  selectedEventId,
  setSelectedEventId,
  selectedBundleId,
  setSelectedBundleId,
  showToast,
}) {
  const [roster, setRoster] = useState([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterFilter, setRosterFilter] = useState('all'); // 'all' | 'pending' | 'checked_in'
  const [togglingId, setTogglingId] = useState('');

  // Walk-up inline form state
  const [showWalkupForm, setShowWalkupForm] = useState(false);
  const [walkupName, setWalkupName] = useState('');
  const [walkupEmail, setWalkupEmail] = useState('');
  const [walkupType, setWalkupType] = useState('drafter');
  const [walkupQty, setWalkupQty] = useState(1);
  const [walkupCheckedIn, setWalkupCheckedIn] = useState(true);
  const [addingWalkup, setAddingWalkup] = useState(false);

  // CSV upload state
  const csvInputRef = useRef(null);
  const [importingCsv, setImportingCsv] = useState(false);

  // Door Raffle POS modal state
  const [raffleTargetAttendee, setRaffleTargetAttendee] = useState(null);
  const [processingRaffleCheckout, setProcessingRaffleCheckout] = useState(false);
  const [raffleModalError, setRaffleModalError] = useState('');

  const loadEventRoster = useCallback(async (eventId) => {
    if (!eventId) {
      setRoster([]);
      return;
    }
    setLoadingRoster(true);
    try {
      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_manage_attendees',
          sub_action: 'get_roster',
          event_id: eventId,
        }),
      });
      const json = await res.json();
      if (json?.success && Array.isArray(json?.data?.attendees)) {
        setRoster(json.data.attendees);
      } else {
        setRoster([]);
      }
    } catch (err) {
      console.error('Failed loading event roster:', err);
      setRoster([]);
    } finally {
      setLoadingRoster(false);
    }
  }, []);

  useEffect(() => {
    if (selectedEventId) {
      loadEventRoster(selectedEventId);
    } else {
      setRoster([]);
    }
  }, [selectedEventId, loadEventRoster]);

  const handleToggleCheckIn = async (attendeeId) => {
    if (!selectedEventId || togglingId) return;
    setTogglingId(attendeeId);
    try {
      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_manage_attendees',
          sub_action: 'toggle_checkin',
          event_id: selectedEventId,
          attendee_id: attendeeId,
        }),
      });
      const json = await res.json();
      if (json?.success && Array.isArray(json?.data?.attendees)) {
        setRoster(json.data.attendees);
      }
    } catch {
      showToast('error', 'Failed to update check-in status.');
    } finally {
      setTogglingId('');
    }
  };

  const handleAddWalkupSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEventId || !walkupName.trim()) return;
    setAddingWalkup(true);
    try {
      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_manage_attendees',
          sub_action: 'add_walkup',
          event_id: selectedEventId,
          name: walkupName.trim(),
          email: walkupEmail.trim(),
          ticket_type: walkupType,
          quantity: walkupQty,
          checked_in: walkupCheckedIn,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.data?.message || 'Could not add attendee.');
      }
      if (Array.isArray(json?.data?.attendees)) {
        setRoster(json.data.attendees);
      }
      setWalkupName('');
      setWalkupEmail('');
      setWalkupQty(1);
      setShowWalkupForm(false);
      showToast('success', json?.data?.message || 'Walk-up attendee added!');
    } catch (err) {
      showToast('error', err.message || 'Failed adding walk-up attendee.');
    } finally {
      setAddingWalkup(false);
    }
  };

  const handleCsvFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedEventId) return;

    setImportingCsv(true);
    try {
      const text = await file.text();
      const rows = parseAttendeeCsv(text);
      if (rows.length === 0) {
        throw new Error(
          'No valid rows found in CSV. Include columns like Name, Email, Type (Drafter/Spectator), Quantity.'
        );
      }

      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_manage_attendees',
          sub_action: 'import_csv',
          event_id: selectedEventId,
          skip_duplicates: true,
          rows,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.data?.message || 'CSV import failed.');
      }
      if (Array.isArray(json?.data?.attendees)) {
        setRoster(json.data.attendees);
      }
      showToast('success', json?.data?.message || `Imported ${rows.length} rows from CSV.`);
    } catch (err) {
      showToast('error', err.message || 'Could not import CSV file.');
    } finally {
      setImportingCsv(false);
      if (csvInputRef.current) {
        csvInputRef.current.value = '';
      }
    }
  };

  const handleRemoveAttendee = async (attendee) => {
    if (!window.confirm(`Remove ${attendee.name} from this event's check-in list?`)) return;
    try {
      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_manage_attendees',
          sub_action: 'delete_attendee',
          event_id: selectedEventId,
          attendee_id: attendee.id,
        }),
      });
      const json = await res.json();
      if (json?.success && Array.isArray(json?.data?.attendees)) {
        setRoster(json.data.attendees);
        showToast('success', 'Attendee removed from roster.');
      }
    } catch {
      showToast('error', 'Failed to remove attendee.');
    }
  };

  const openRafflePosModal = (attendee) => {
    setRaffleModalError('');
    if (
      !selectedBundleId ||
      !raffleBundlesForm.some((b) => String(b.id) === String(selectedBundleId))
    ) {
      setSelectedBundleId(raffleBundlesForm[1]?.id || raffleBundlesForm[0]?.id || '');
    }
    setRaffleTargetAttendee(attendee);
  };

  const executeRafflePosCheckout = async () => {
    if (!selectedEventId || !selectedBundleId) return;
    setProcessingRaffleCheckout(true);
    setRaffleModalError('');

    try {
      const returnUrlObj = new URL(window.location.href);
      returnUrlObj.searchParams.set('tab', 'admin');
      returnUrlObj.searchParams.set('posEvent', selectedEventId);

      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'dno_raffle_bundle',
          eventId: selectedEventId,
          bundleId: selectedBundleId,
          attendeeId: raffleTargetAttendee?.id || '',
          attendeeName: raffleTargetAttendee?.name || 'Walk-Up Raffle Buyer',
          attendeeEmail: raffleTargetAttendee?.email || '',
          returnUrl: returnUrlObj.toString(),
        }),
      });

      const data = await res.json();
      if (res.ok && isSafeStripeCheckoutUrl(data?.url)) {
        window.location.href = data.url;
      } else {
        throw new Error(data?.error || 'Unable to launch Stripe Checkout for raffle tickets.');
      }
    } catch (err) {
      const message = err.message || 'Raffle checkout failed.';
      setRaffleModalError(message);
      showToast('error', message);
      setProcessingRaffleCheckout(false);
    }
  };

  const filteredRoster = roster.filter((att) => {
    if (rosterFilter === 'checked_in' && !att.checked_in) return false;
    if (rosterFilter === 'pending' && att.checked_in) return false;
    if (rosterSearch.trim()) {
      const q = rosterSearch.toLowerCase();
      const matchName = String(att.name || '').toLowerCase().includes(q);
      const matchEmail = String(att.email || '').toLowerCase().includes(q);
      if (!matchName && !matchEmail) return false;
    }
    return true;
  });

  const totalHeadcount = roster.reduce((sum, a) => sum + Math.max(1, Number(a.quantity || 1)), 0);
  const checkedInCount = roster
    .filter((a) => a.checked_in)
    .reduce((sum, a) => sum + Math.max(1, Number(a.quantity || 1)), 0);
  const totalRaffleSold = roster.reduce((sum, a) => sum + Number(a.raffle_tickets || 0), 0);

  return (
    <>
      {/* Door Raffle Ticket POS Modal */}
      {raffleTargetAttendee && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-[#151515] border border-gray-800 rounded-3xl p-6 md:p-8 w-full max-w-md text-white shadow-2xl relative my-auto">
            <button
              type="button"
              onClick={() => {
                setRaffleTargetAttendee(null);
                setRaffleModalError('');
              }}
              disabled={processingRaffleCheckout}
              className="absolute top-4 right-4 text-gray-500 hover:text-white p-2"
            >
              <X size={20} />
            </button>

            <div className="mx-auto w-12 h-12 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-[#f5a623] mb-4">
              <Ticket size={24} />
            </div>

            <h3 className="text-2xl font-black uppercase italic tracking-tight text-center mb-1">
              Door Raffle Checkout
            </h3>
            <p className="text-xs text-gray-400 text-center mb-6">
              Attendee: <strong className="text-white">{raffleTargetAttendee.name}</strong>
              {raffleTargetAttendee.email ? ` (${raffleTargetAttendee.email})` : ''}
            </p>

            <div className="space-y-2.5 mb-5">
              {raffleBundlesForm.map((bundle) => {
                const isSelected = String(bundle.id) === String(selectedBundleId);
                return (
                  <button
                    key={bundle.id}
                    type="button"
                    onClick={() => {
                      setSelectedBundleId(bundle.id);
                      setRaffleModalError('');
                    }}
                    disabled={processingRaffleCheckout}
                    className={`w-full p-4 rounded-2xl border flex items-center justify-between transition-all text-left ${
                      isSelected
                        ? 'bg-gradient-to-r from-[#f5a623]/20 to-[#c30b16]/20 border-[#f5a623] shadow-lg'
                        : 'bg-[#111] border-gray-800 hover:border-gray-600'
                    }`}
                  >
                    <div>
                      <span className="block text-sm font-black uppercase tracking-wide text-white">
                        {bundle.label}
                      </span>
                      <span className="block text-[11px] font-bold text-gray-400">
                        {bundle.tickets} Raffle Ticket{Number(bundle.tickets) !== 1 ? 's' : ''} (
                        ${(Number(bundle.price) / Math.max(1, Number(bundle.tickets))).toFixed(2)}
                        /ea)
                      </span>
                    </div>
                    <span className="text-lg font-black text-[#f5a623]">
                      ${Number(bundle.price).toFixed(2)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* In-Modal Error Feedback so errors are never hidden behind the backdrop */}
            {raffleModalError && (
              <div className="mb-4 rounded-xl bg-red-950/60 border border-red-500/40 p-3.5 flex items-start gap-2.5 text-left">
                <AlertCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
                <span className="text-xs font-bold text-red-300 leading-snug">
                  {raffleModalError}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={executeRafflePosCheckout}
              disabled={processingRaffleCheckout || !selectedBundleId}
              className="w-full py-4 rounded-xl bg-gradient-to-r from-[#f5a623] to-[#c30b16] text-white font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
            >
              {processingRaffleCheckout ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                'Open Stripe Card Checkout'
              )}
            </button>
            <p className="text-[10px] text-gray-500 text-center mt-3">
              Raffle proceeds are tracked separately from Charity totals and credit automatically to
              this attendee upon payment.
            </p>
          </div>
        </div>
      )}

      {/* Main Check-In Roster Card */}
      <div className="bg-[#111] border border-gray-800 rounded-3xl p-6 md:p-8 space-y-6 shadow-inner">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-800 pb-5">
          <div className="flex-1">
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1.5">
              Active Live Event Roster
            </label>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="w-full md:max-w-md bg-[#181818] border border-gray-700 rounded-xl px-4 py-3 text-sm font-black text-white focus:outline-none focus:border-[#1b75bb]"
            >
              {liveEventsForm.length === 0 ? (
                <option value="">No live events created yet</option>
              ) : (
                liveEventsForm.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.city} — {ev.date_label} ({String(ev.status || 'open').toUpperCase()})
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Quick Actions: Walk-Up & CSV Upload */}
          {selectedEventId && (
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                disabled={importingCsv}
                className="px-4 py-3 rounded-xl bg-[#181818] hover:bg-gray-800 border border-gray-700 text-gray-200 text-xs font-black uppercase tracking-widest flex items-center gap-2 transition-colors"
              >
                {importingCsv ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Upload size={15} className="text-[#1b75bb]" />
                )}
                Upload CSV
              </button>

              <button
                type="button"
                onClick={() => setShowWalkupForm((prev) => !prev)}
                className="px-4 py-3 rounded-xl bg-[#1b75bb] hover:bg-blue-600 text-white text-xs font-black uppercase tracking-widest flex items-center gap-2 transition-colors shadow-md"
              >
                <UserPlus size={15} /> Add Walk-Up
              </button>
            </div>
          )}
        </div>

        {/* Inline Add Walk-Up Form */}
        {showWalkupForm && selectedEventId && (
          <form
            onSubmit={handleAddWalkupSubmit}
            className="bg-[#181818] border border-[#1b75bb]/40 rounded-2xl p-5 space-y-4 animate-in fade-in"
          >
            <div className="flex items-center justify-between">
              <h5 className="text-xs font-black uppercase tracking-widest text-[#1b75bb]">
                Add Door Walk-Up Attendee
              </h5>
              <button
                type="button"
                onClick={() => setShowWalkupForm(false)}
                className="text-gray-500 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                required
                value={walkupName}
                onChange={(e) => setWalkupName(e.target.value)}
                placeholder="Full Name *"
                className="lg:col-span-2 bg-[#111] border border-gray-700 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white"
              />
              <input
                type="email"
                value={walkupEmail}
                onChange={(e) => setWalkupEmail(e.target.value)}
                placeholder="Email (optional, for Link)"
                className="bg-[#111] border border-gray-700 rounded-xl px-3.5 py-2.5 text-xs text-white"
              />
              <select
                value={walkupType}
                onChange={(e) => setWalkupType(e.target.value)}
                className="bg-[#111] border border-gray-700 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white"
              >
                <option value="drafter">Drafter Ticket</option>
                <option value="spectator">Spectator Pass</option>
              </select>
              <input
                type="number"
                min={1}
                max={20}
                value={walkupQty}
                onChange={(e) => setWalkupQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="bg-[#111] border border-gray-700 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white"
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={walkupCheckedIn}
                  onChange={(e) => setWalkupCheckedIn(e.target.checked)}
                  className="rounded border-gray-700 bg-[#111] text-emerald-500"
                />
                Mark as Checked In immediately
              </label>
              <button
                type="submit"
                disabled={addingWalkup}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2"
              >
                {addingWalkup ? <Loader2 size={14} className="animate-spin" /> : 'Save Attendee'}
              </button>
            </div>
          </form>
        )}

        {/* Event KPI Summary Strip */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-[#151515] border border-gray-800 rounded-2xl p-4">
            <span className="block text-[10px] font-black uppercase tracking-widest text-gray-500">
              Checked In
            </span>
            <span className="text-2xl font-black text-emerald-400">
              {checkedInCount}{' '}
              <span className="text-sm text-gray-500 font-bold">/ {totalHeadcount}</span>
            </span>
          </div>
          <div className="bg-[#151515] border border-gray-800 rounded-2xl p-4">
            <span className="block text-[10px] font-black uppercase tracking-widest text-gray-500">
              Roster Entries
            </span>
            <span className="text-2xl font-black text-white">{roster.length}</span>
          </div>
          <div className="bg-[#151515] border border-gray-800 rounded-2xl p-4">
            <span className="block text-[10px] font-black uppercase tracking-widest text-gray-500">
              Raffle Tickets Sold
            </span>
            <span className="text-2xl font-black text-[#f5a623]">{totalRaffleSold}</span>
          </div>
        </div>

        {/* Search & Status Filter Bar */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500"
            />
            <input
              type="text"
              value={rosterSearch}
              onChange={(e) => setRosterSearch(e.target.value)}
              placeholder="Search attendee name or email..."
              className="w-full bg-[#151515] border border-gray-800 rounded-xl pl-10 pr-4 py-2.5 text-xs font-bold text-white focus:outline-none focus:border-[#1b75bb]"
            />
          </div>
          <div className="flex items-center gap-1.5 bg-[#151515] p-1 rounded-xl border border-gray-800">
            {[
              { id: 'all', label: 'All' },
              { id: 'pending', label: 'Not Checked In' },
              { id: 'checked_in', label: 'Checked In' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setRosterFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-colors ${
                  rosterFilter === f.id
                    ? 'bg-[#1b75bb] text-white'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Attendee Check-In List */}
        {loadingRoster ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-[#1b75bb]" />
          </div>
        ) : filteredRoster.length === 0 ? (
          <div className="bg-[#151515] border border-dashed border-gray-800 rounded-2xl p-10 text-center space-y-2">
            <p className="text-xs font-black uppercase tracking-widest text-gray-400">
              No attendees found for this filter
            </p>
            <p className="text-xs text-gray-500">
              Tickets sold on DraftNightOut.com populate here automatically, or upload a CSV / add a
              walk-up above.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredRoster.map((att) => {
              const isSpectator = att.ticket_type === 'spectator';
              const isChecked = Boolean(att.checked_in);
              return (
                <div
                  key={att.id}
                  className={`bg-[#151515] border rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                    isChecked ? 'border-emerald-500/40 bg-emerald-950/10' : 'border-gray-800'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-white font-black text-sm">{att.name}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                          isSpectator
                            ? 'bg-purple-950/50 border-purple-500/30 text-purple-300'
                            : 'bg-blue-950/50 border-blue-500/30 text-blue-300'
                        }`}
                      >
                        {isSpectator ? 'Spectator' : 'Drafter'} × {att.quantity || 1}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-gray-800 text-gray-400 text-[10px] font-bold uppercase">
                        {att.source || 'stripe'}
                      </span>
                      {Number(att.raffle_tickets || 0) > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[#f5a623] text-[10px] font-black uppercase">
                          🎟 {att.raffle_tickets} Raffle
                        </span>
                      )}
                    </div>
                    {att.email && <p className="text-xs text-gray-500 truncate">{att.email}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openRafflePosModal(att)}
                      className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-[#f5a623] text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors"
                    >
                      <Ticket size={14} /> Buy Raffle Tickets
                    </button>

                    <button
                      type="button"
                      disabled={togglingId === att.id}
                      onClick={() => handleToggleCheckIn(att.id)}
                      className={`px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all ${
                        isChecked
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md'
                          : 'bg-[#1f1f1f] hover:bg-gray-700 border border-gray-700 text-gray-200'
                      }`}
                    >
                      {togglingId === att.id ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Check size={14} />
                      )}
                      {isChecked ? 'Checked In' : 'Check In'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveAttendee(att)}
                      className="p-2.5 rounded-xl text-gray-500 hover:text-red-400 hover:bg-red-950/20 transition-colors"
                      title="Remove from roster"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}