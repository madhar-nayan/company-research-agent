import { useEffect, useState } from 'react';
import {
  MessageSquare,
  Send,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Bot,
  User,
  ShieldAlert,
} from 'lucide-react';
import {
  extractApiError,
  getWhatsAppStatus,
  sendWhatsAppReport,
  simulateWhatsAppWebhook,
} from '../api/researchApi';

function WhatsAppIntegration() {
  const [waStatus, setWaStatus] = useState({
    configured: false,
    mode: 'simulator',
  });

  // Webhook simulator state
  const [simFrom, setSimFrom] = useState('+15551234567');
  const [simCompany, setSimCompany] = useState('');
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState('');
  const [messages, setMessages] = useState([]);

  // Direct send summary state
  const [sendTo, setSendTo] = useState('');
  const [sendReportId, setSendReportId] = useState('');
  const [includeQuestions, setIncludeQuestions] = useState(true);
  const [sendLoading, setSendLoading] = useState(false);
  const [sendResult, setSendResult] = useState(null);
  const [sendError, setSendError] = useState('');

  useEffect(() => {
    let active = true;
    getWhatsAppStatus()
      .then((status) => {
        if (active) setWaStatus(status);
      })
      .catch(() => {
        if (active) setWaStatus({ configured: false, mode: 'simulator' });
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSimulateWebhook = async (e) => {
    e.preventDefault();
    const company = simCompany.trim();
    if (!company) {
      setSimError('Enter a company name to simulate an incoming WhatsApp message.');
      return;
    }

    setSimLoading(true);
    setSimError('');

    const incomingEntry = {
      id: `in-${Date.now()}`,
      direction: 'incoming',
      sender: simFrom.trim() || '+15551234567',
      text: company,
      timestamp: new Date().toLocaleTimeString(),
    };

    setMessages((prev) => [...prev, incomingEntry]);

    try {
      const data = await simulateWhatsAppWebhook({
        from: simFrom.trim(),
        companyName: company,
      });

      const outgoing = data?.outgoing;
      setMessages((prev) => [
        ...prev,
        {
          id: `out-${Date.now()}`,
          direction: 'outgoing',
          sender: outgoing?.simulated ? 'WhatsApp Simulator' : 'WhatsApp Cloud API',
          text: outgoing?.message || 'No response body returned.',
          simulated: Boolean(outgoing?.simulated),
          notice: outgoing?.notice || '',
          timestamp: new Date().toLocaleTimeString(),
        },
      ]);
      setSimCompany('');
    } catch (error) {
      setSimError(extractApiError(error));
    } finally {
      setSimLoading(false);
    }
  };

  const handleSendReport = async (e) => {
    e.preventDefault();
    if (!sendTo.trim() || !sendReportId.trim()) {
      setSendError('Recipient phone number and Report ID are required.');
      return;
    }

    setSendLoading(true);
    setSendError('');
    setSendResult(null);

    try {
      const data = await sendWhatsAppReport({
        to: sendTo.trim(),
        reportId: sendReportId.trim(),
        includeQuestions,
      });
      setSendResult(data?.delivery || data);
    } catch (error) {
      setSendError(extractApiError(error));
    } finally {
      setSendLoading(false);
    }
  };

  const isLive = waStatus.configured && waStatus.mode === 'live';

  return (
    <div className="space-y-6">
      {/* Status Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0B1426]">
                Meta WhatsApp Cloud API
              </h2>
              <p className="text-xs text-slate-500">
                Credentials are stored strictly on the backend in{' '}
                <code className="font-mono">backend/.env</code> and never exposed to the browser.
              </p>
            </div>
          </div>

          <span
            className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
              isLive
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-700'
            }`}
          >
            {isLive ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Live Meta Cloud API
              </>
            ) : (
              <>
                <ShieldAlert className="h-3.5 w-3.5" />
                Webhook Simulator Mode
              </>
            )}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* WhatsApp Webhook Simulator */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div>
            <h3 className="text-base font-semibold text-[#0B1426]">
              WhatsApp Webhook Simulator
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Enter a company name to trigger{' '}
              <code className="font-mono">POST /api/whatsapp/webhook</code> and
              run the actual research pipeline.
            </p>

            <form onSubmit={handleSimulateWebhook} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="simFrom"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Sender Number
                  </label>
                  <input
                    id="simFrom"
                    type="text"
                    value={simFrom}
                    onChange={(e) => setSimFrom(e.target.value)}
                    disabled={simLoading}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="simCompany"
                    className="mb-1 block text-xs font-semibold text-slate-700"
                  >
                    Company Name Message
                  </label>
                  <input
                    id="simCompany"
                    type="text"
                    value={simCompany}
                    onChange={(e) => setSimCompany(e.target.value)}
                    placeholder="e.g., Stripe"
                    disabled={simLoading}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={simLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B1426] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#162442] disabled:opacity-60"
              >
                {simLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {simLoading ? 'Running Research Pipeline...' : 'Simulate Incoming Message'}
              </button>
            </form>

            {simError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{simError}</span>
              </div>
            )}
          </div>

          {/* Chat Thread */}
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 min-h-56 max-h-96 overflow-y-auto space-y-3">
            {messages.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-400">
                Simulated incoming and outgoing WhatsApp messages will appear here.
              </p>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.direction === 'incoming' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-xs shadow-xs ${
                      msg.direction === 'incoming'
                        ? 'bg-[#0B1426] text-white'
                        : 'border border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    <div className="mb-1 flex items-center gap-1.5 text-[10px] opacity-75">
                      {msg.direction === 'incoming' ? (
                        <User className="h-3 w-3" />
                      ) : (
                        <Bot className="h-3 w-3" />
                      )}
                      <span className="font-semibold">{msg.sender}</span>
                      <span>· {msg.timestamp}</span>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans leading-relaxed">
                      {msg.text}
                    </pre>
                    {msg.simulated && msg.notice && (
                      <p className="mt-2 border-t border-slate-100 pt-1.5 text-[10px] font-medium text-amber-700">
                        {msg.notice}
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Send Saved Research Report via WhatsApp */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h3 className="text-base font-semibold text-[#0B1426]">
            Send Research Summary to WhatsApp
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Deliver a saved MongoDB research report and meeting preparation
            questions via <code className="font-mono">POST /api/whatsapp/send</code>.
          </p>

          <form onSubmit={handleSendReport} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="sendTo"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Recipient WhatsApp Number
              </label>
              <input
                id="sendTo"
                type="text"
                value={sendTo}
                onChange={(e) => setSendTo(e.target.value)}
                placeholder="+15551234567"
                disabled={sendLoading}
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="sendReportId"
                className="mb-1.5 block text-xs font-semibold text-slate-700"
              >
                Research Report ID (MongoDB _id)
              </label>
              <input
                id="sendReportId"
                type="text"
                value={sendReportId}
                onChange={(e) => setSendReportId(e.target.value)}
                placeholder="Paste report _id from Research History"
                disabled={sendLoading}
                className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 cursor-pointer">
              <span className="text-xs font-semibold text-[#0B1426]">
                Include Meeting Preparation Questions
              </span>
              <input
                type="checkbox"
                checked={includeQuestions}
                onChange={(e) => setIncludeQuestions(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
            </label>

            <button
              type="submit"
              disabled={sendLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {sendLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {isLive ? 'Send WhatsApp Summary' : 'Simulate WhatsApp Summary'}
            </button>
          </form>

          {sendError && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{sendError}</span>
            </div>
          )}

          {sendResult && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
              <p className="font-semibold text-[#0B1426]">
                {sendResult.simulated
                  ? 'Simulated Delivery (No Real Message Sent)'
                  : 'Delivered via Meta WhatsApp Cloud API'}
              </p>
              {sendResult.notice && (
                <p className="mt-1 text-amber-700">{sendResult.notice}</p>
              )}
              <pre className="mt-2 whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 font-sans text-slate-700">
                {sendResult.message}
              </pre>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default WhatsAppIntegration;
