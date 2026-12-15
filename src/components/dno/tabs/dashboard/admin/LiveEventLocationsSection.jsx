"use client";
import React from 'react';
import { Save, Plus, Trash2, Loader2, Calendar, Clock } from 'lucide-react';

export default function LiveEventLocationsSection({
  liveEventsForm,
  setLiveEventsForm,
  selectedEventId,
  setSelectedEventId,
  isSaving,
  setIsSaving,
  showToast,
  clearStatusBanner,
}) {
  const handleAddLiveEvent = () => {
    const newEv = {
      id: `event-${Date.now()}`,
      city: 'New Live Event City',
      subtitle: 'Draft Night Out Live',
      description:
        'Join us in person for live fantasy drafts, drinks, giveaways, and raffles!',
      date_label: 'August 15, 2026',
      time_label: '6pm - 10pm ET',
      venue_name: 'Sports Bar & Grille',
      venue_address: '123 Main St, City, ST',
      status: 'open',
      ticket_source: 'dno',
      external_url: '',
      external_button_label: 'Get Tickets',
      drafter_price: 35,
      drafter_capacity: 48,
      spectator_enabled: true,
      spectator_price: 20,
      spectator_capacity: 30,
      drafter_sold: 0,
      spectator_sold: 0,
    };
    setLiveEventsForm((prev) => [newEv, ...prev]);
  };

  const handleUpdateEventField = (idx, field, value) => {
    setLiveEventsForm((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const handleRemoveLiveEvent = (idx) => {
    const target = liveEventsForm[idx];
    if (
      !window.confirm(
        `Remove "${target?.city || 'this event'}" from Live Events? (Existing attendee records remain stored safely in WordPress.)`
      )
    ) {
      return;
    }
    setLiveEventsForm((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveLiveEvents = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    clearStatusBanner();

    try {
      const res = await fetch('/api/scl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'dno_admin_save_site_content',
          section: 'live_events',
          live_events: liveEventsForm,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.data?.message || json?.message || 'Failed to save live events.');
      }
      if (Array.isArray(json?.data?.live_events)) {
        setLiveEventsForm(json.data.live_events);
        const stillExists = json.data.live_events.some((ev) => ev.id === selectedEventId);
        if (!stillExists) {
          setSelectedEventId(json.data.live_events[0]?.id || '');
        }
      }
      showToast('success', 'Live Event locations & ticket pricing published!');
    } catch (err) {
      showToast('error', err.message || 'Unable to save live events.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSaveLiveEvents} className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-lg font-black text-white uppercase italic tracking-wide">
            Live Event Locations &amp; Ticket Pricing
          </h4>
          <p className="text-xs text-gray-500">
            Configure city cards shown on the Drafts → Live Events tab and set Drafter/Spectator
            pricing.
          </p>
        </div>
        <button
          type="button"
          onClick={handleAddLiveEvent}
          className="px-4 py-2.5 rounded-xl bg-[#1b75bb] hover:bg-blue-600 text-white text-xs font-black uppercase tracking-widest flex items-center gap-1.5 shadow-md shrink-0"
        >
          <Plus size={15} /> Add Live Event
        </button>
      </div>

      {liveEventsForm.map((ev, idx) => (
        <div
          key={ev.id || idx}
          className="bg-[#111] border border-gray-800 rounded-3xl p-6 space-y-5 shadow-inner"
        >
          <div className="flex items-center justify-between border-b border-gray-800 pb-3">
            <span className="text-xs font-black uppercase tracking-widest text-[#f5a623]">
              Event #{idx + 1} — {ev.city || 'Untitled Event'}
            </span>
            <button
              type="button"
              onClick={() => handleRemoveLiveEvent(idx)}
              className="p-2 rounded-lg bg-red-950/30 border border-red-900/40 text-red-400 hover:text-red-300"
            >
              <Trash2 size={14} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                City / Event Title *
              </label>
              <input
                type="text"
                required
                value={ev.city}
                onChange={(e) => handleUpdateEventField(idx, 'city', e.target.value)}
                placeholder="e.g. Canton, OH"
                className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm font-bold text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                Subtitle / Host
              </label>
              <input
                type="text"
                value={ev.subtitle}
                onChange={(e) => handleUpdateEventField(idx, 'subtitle', e.target.value)}
                placeholder="e.g. Fantasy Football Expo"
                className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                Event Status
              </label>
              <select
                value={ev.status || 'open'}
                onChange={(e) => handleUpdateEventField(idx, 'status', e.target.value)}
                className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2.5 text-xs font-black text-white"
              >
                <option value="open">Registration Open</option>
                <option value="coming_soon">Coming Soon</option>
                <option value="sold_out">Sold Out</option>
                <option value="concluded">Event Concluded</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                <Calendar size={11} className="inline mr-1" /> Date Label
              </label>
              <input
                type="text"
                value={ev.date_label}
                onChange={(e) => handleUpdateEventField(idx, 'date_label', e.target.value)}
                placeholder="July 25, 2026"
                className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                <Clock size={11} className="inline mr-1" /> Time Label
              </label>
              <input
                type="text"
                value={ev.time_label}
                onChange={(e) => handleUpdateEventField(idx, 'time_label', e.target.value)}
                placeholder="12pm - 4pm ET"
                className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                Venue Name
              </label>
              <input
                type="text"
                value={ev.venue_name}
                onChange={(e) => handleUpdateEventField(idx, 'venue_name', e.target.value)}
                placeholder="Jerzee's Sports Grille"
                className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                Venue Address
              </label>
              <input
                type="text"
                value={ev.venue_address}
                onChange={(e) => handleUpdateEventField(idx, 'venue_address', e.target.value)}
                placeholder="5260 Dressler Rd NW, Canton, OH"
                className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2 text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
              Event Description
            </label>
            <textarea
              rows={2}
              value={ev.description}
              onChange={(e) => handleUpdateEventField(idx, 'description', e.target.value)}
              className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2 text-xs text-gray-200"
            />
          </div>

          {/* Ticket Sales Mode & Pricing */}
          <div className="pt-4 border-t border-gray-800 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                  Ticket Sales Mode
                </label>
                <select
                  value={ev.ticket_source || 'dno'}
                  onChange={(e) => handleUpdateEventField(idx, 'ticket_source', e.target.value)}
                  className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2.5 text-xs font-black text-white"
                >
                  <option value="dno">
                    Sell Directly on DNO (Auto-populates Check-In Roster)
                  </option>
                  <option value="external">
                    External Ticket Site (Use CSV Upload for Check-In)
                  </option>
                </select>
              </div>

              {ev.ticket_source === 'external' && (
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                    External Ticket URL (Optional)
                  </label>
                  <input
                    type="url"
                    value={ev.external_url || ''}
                    onChange={(e) => handleUpdateEventField(idx, 'external_url', e.target.value)}
                    placeholder="https://theffexpo.com/..."
                    className="w-full bg-[#151515] border border-gray-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-white"
                  />
                </div>
              )}
            </div>

            {ev.ticket_source === 'dno' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-[#151515] p-4 rounded-2xl border border-gray-800">
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-blue-400 mb-1">
                    Drafter Price ($)
                  </label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={ev.drafter_price ?? 35}
                    onChange={(e) => handleUpdateEventField(idx, 'drafter_price', e.target.value)}
                    className="w-full bg-[#111] border border-gray-700 rounded-xl px-3 py-2 text-xs font-black text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-widest text-blue-400 mb-1">
                    Drafter Spots (0 = ∞)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={ev.drafter_capacity ?? 60}
                    onChange={(e) =>
                      handleUpdateEventField(idx, 'drafter_capacity', e.target.value)
                    }
                    className="w-full bg-[#111] border border-gray-700 rounded-xl px-3 py-2 text-xs font-black text-white"
                  />
                </div>

                <div className="flex items-center pt-4">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-purple-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(ev.spectator_enabled)}
                      onChange={(e) =>
                        handleUpdateEventField(idx, 'spectator_enabled', e.target.checked)
                      }
                      className="rounded border-gray-700 bg-[#111] text-purple-500"
                    />
                    Offer Spectator Pass
                  </label>
                </div>

                {ev.spectator_enabled && (
                  <>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-purple-400 mb-1">
                        Spectator Price ($)
                      </label>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={ev.spectator_price ?? 20}
                        onChange={(e) =>
                          handleUpdateEventField(idx, 'spectator_price', e.target.value)
                        }
                        className="w-full bg-[#111] border border-gray-700 rounded-xl px-3 py-2 text-xs font-black text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-widest text-purple-400 mb-1">
                        Spectator Spots (0 = ∞)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={ev.spectator_capacity ?? 40}
                        onChange={(e) =>
                          handleUpdateEventField(idx, 'spectator_capacity', e.target.value)
                        }
                        className="w-full bg-[#111] border border-gray-700 rounded-xl px-3 py-2 text-xs font-black text-white"
                      />
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      ))}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isSaving}
          className="px-8 py-4 rounded-xl bg-gradient-to-r from-teal-400 to-[#1b75bb] text-white font-black uppercase tracking-widest text-xs flex items-center gap-2 shadow-lg disabled:opacity-50"
        >
          {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          Save &amp; Publish Live Events
        </button>
      </div>
    </form>
  );
}