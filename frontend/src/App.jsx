
import { useState } from "react";

const COLORS = {
  Confirmed: "bg-teal-100 text-teal-800",
  Unclear: "bg-amber-100 text-amber-800",
  Missing: "bg-red-100 text-red-800",
};

function highlight(text, words) {
  if (!words?.length) return text;
  const parts = text.split(new RegExp(`(${words.join("|")})`, "gi"));
  return parts.map((p, i) =>
    words.includes(p.toLowerCase())
      ? <mark key={i} className="bg-amber-200 rounded px-1">{p}</mark>
      : p
  );
}

function buildBrief(request, d) {
  const by = (l) => d.points.filter((p) => p.label === l);
  let t = `ORIGINAL REQUEST\n"${request}"\n\nCONFIRMED\n`;
  t += by("Confirmed").map((p) => `- ${p.topic}: "${p.phrase}"`).join("\n") || "- None";
  t += `\n\nUNCLEAR\n` + (by("Unclear").map((p) => `- ${p.topic}: ${p.explanation}`).join("\n") || "- None");
  t += `\n\nMISSING\n` + (by("Missing").map((p) => `- ${p.topic}: ${p.explanation}`).join("\n") || "- None");
  t += `\n\nDELIVERABLES CHECKLIST\n` + (d.deliverables.map((x) => `[ ] ${x}`).join("\n") || "- Nothing stated yet");
  t += `\n\nQUESTIONS FOR THE CLIENT\n` + d.questions.map((q, i) => `${i + 1}. ${q}`).join("\n");
  return t;
}

export default function App() {
  const [text, setText] = useState("");
  const [result, setResult] = useState(null);
  const [brief, setBrief] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState("en-IN");

  async function generate() {
    if (!text.trim()) return setError("Please paste or speak a request first.");
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request: text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      setResult(data);
      setBrief(buildBrief(text, data));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  function startVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setError("Voice input works in Chrome or Edge.");
      return;
    }
    const rec = new SR();
    rec.lang = lang;
    rec.onstart = () => {
      setListening(true);
      setError("");
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => {
      setListening(false);
      setError("Could not hear you. Allow the microphone and try again.");
    };
    rec.onresult = (e) => {
      const spoken = e.results[0][0].transcript;
      setText((prev) => (prev + " " + spoken).trim());
    };
    rec.start();
  }

  async function copyBrief() {
    await navigator.clipboard.writeText(brief);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <h1 className="text-3xl font-bold text-blue-900">BriefReady</h1>
      <p className="text-slate-500 mb-6">Speak it. Paste it. Get it clear.</p>

      <div className="grid md:grid-cols-2 gap-6">
        {/* LEFT PANEL: input */}
        <section className="bg-white rounded-xl shadow p-4">
          <h2 className="font-semibold mb-2">Client request</h2>
          <textarea
            className="w-full h-48 border rounded p-2"
            maxLength={2000}
            placeholder="Paste the client's request here, or click Speak instead..."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="text-right text-xs text-slate-400">{text.length}/2000</div>

          <div className="flex flex-wrap items-center gap-3 mt-3">
            <button
              onClick={generate}
              disabled={loading}
              className="bg-blue-600 text-white px-5 py-2 rounded disabled:opacity-50"
            >
              {loading ? "Analysing..." : "Generate Brief →"}
            </button>
            <button
              onClick={startVoice}
              className="bg-slate-200 px-4 py-2 rounded"
            >
              {listening ? "🎙 Listening..." : "🎙 Speak instead"}
            </button>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="border rounded px-2 py-2"
            >
              <option value="en-IN">English</option>
              <option value="te-IN">Telugu</option>
              <option value="hi-IN">Hindi</option>
            </select>
          </div>

          {error && <p className="text-red-600 mt-2">{error}</p>}

          {result && (
            <div className="mt-4 p-3 bg-slate-50 rounded">
              <h3 className="font-semibold text-sm mb-1">
                Original request (vague words highlighted)
              </h3>
              <p>{highlight(text, result.vagueWords)}</p>
            </div>
          )}
        </section>

        {/* RIGHT PANEL: output */}
        <section className="bg-white rounded-xl shadow p-4">
          <h2 className="font-semibold mb-2">Draft brief</h2>
          {!result && <p className="text-slate-400">Results will appear here.</p>}
          {result && (
            <>
              <ul className="space-y-2">
                {result.points.map((p, i) => (
                  <li key={i} className="border rounded p-2">
                    <span className={`text-xs px-2 py-1 rounded ${COLORS[p.label]}`}>
                      {p.label}
                    </span>
                    <b className="ml-2">{p.topic}</b>
                    {p.phrase && (
                      <div className="italic text-slate-600">"{p.phrase}"</div>
                    )}
                    <div className="text-sm">{p.explanation}</div>
                  </li>
                ))}
              </ul>

              <h3 className="font-semibold mt-4">Questions for the client</h3>
              <ol className="list-decimal ml-5 text-sm">
                {result.questions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ol>

              <h3 className="font-semibold mt-4">Editable brief</h3>
              <textarea
                className="w-full h-64 border rounded p-2 font-mono text-sm"
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
              />
              <button
                onClick={copyBrief}
                className="mt-2 bg-teal-600 text-white px-4 py-2 rounded"
              >
                {copied ? "Copied!" : "Copy brief"}
              </button>
            </>
          )}
        </section>
      </div>
    </div>
  );
}