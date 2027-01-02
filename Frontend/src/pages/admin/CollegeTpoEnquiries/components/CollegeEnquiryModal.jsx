import { useEffect, useState } from "react";
import { useSafeTimeout } from "../../../../hooks/useSafeTimeout";
import { createCollegeEnquiry } from "../../../../services/college/collegeEnquiry";
import { INDIAN_STATES as STATES } from "../../../../constants/indianStates";

const STYLES = `
@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap");

.ce-overlay{
  --bg:#141a26; --panel:#1a2132; --input:#10151f;
  --edge:rgba(59,110,240,.45); --edge-soft:rgba(120,150,220,.18);
  --text:#f2f5fb; --label:#dfe6f5; --muted:#7f8ba6;
  --blue:#2563eb; --blue-hi:#3b82f6; --danger:#ff6b61;
  position:fixed; inset:0; z-index:1000; display:flex; align-items:center; justify-content:center;
  padding:20px; background:rgba(5,8,15,.75); backdrop-filter:blur(4px);
  font-family:"Inter",system-ui,-apple-system,"Segoe UI",sans-serif;
  animation:ce-fade .18s ease-out;
}
.ce-overlay, .ce-overlay *, .ce-overlay *::before, .ce-overlay *::after{ box-sizing:border-box; }
.ce-overlay h2,.ce-overlay h3,.ce-overlay p{ margin:0; }

// .ce-modal{
//   width:100%; max-width:780px; max-height:calc(100vh - 40px);
//   display:flex; flex-direction:column; overflow:hidden;
//   background:var(--bg); color:var(--text);
//   border:1px solid var(--edge); border-radius:22px;
//   box-shadow:0 0 0 1px rgba(37,99,235,.08), 0 30px 90px rgba(0,0,0,.6), 0 0 60px rgba(37,99,235,.12);
//   animation:ce-rise .24s cubic-bezier(.2,.8,.2,1);
// }

.ce-modal{
  position:relative; inset:auto; margin:0; padding:0;
  // width:100%; max-width:780px;
  max-height:calc(100vh - 40px);
  display:flex; flex-direction:column; overflow:hidden;
  /* keep your existing background, color, border, radius, box-shadow, animation */
}

.ce-modal form{
  display:flex; flex-direction:column;
  flex:1; min-height:0; max-height:calc(100vh - 40px); overflow:hidden;
}

.ce-modal{
  position:relative; inset:auto; margin:0; padding:0;
  width:100%; max-width:780px;
  max-height:calc(100vh - 40px);
  display:flex; flex-direction:column; overflow:hidden;
  background:var(--bg); color:var(--text);
  border:1px solid var(--edge); border-radius:22px;
  box-shadow:0 0 0 1px rgba(37,99,235,.08), 0 30px 90px rgba(0,0,0,.6), 0 0 60px rgba(37,99,235,.2);
  animation:ce-rise .24s cubic-bezier(.2,.8,.2,1);
}


.ce-header, .ce-footer{ flex-shrink:0; }
.ce-body{ flex:1; min-height:0; overflow-y:auto; }

/* header */
.ce-header{
  position:relative; text-align:center; padding:28px 32px 22px;
  background:linear-gradient(180deg, rgba(37,99,235,.28) 0%, rgba(37,99,235,0) 100%);
  border-bottom:1px solid var(--edge-soft);
}
.ce-pill{
  display:inline-flex; align-items:center; gap:8px; padding:6px 14px; margin-bottom:14px;
  font-size:13px; font-weight:600; color:#cfe0ff;
  border:1px solid var(--edge); border-radius:999px; background:rgba(37,99,235,.12);
}
.ce-header h2{ font-size:28px; font-weight:800; letter-spacing:-.02em; line-height:1.15; }
.ce-header p{ margin-top:8px; font-size:14.5px; color:#a9b5cf; }
.ce-close{
  position:absolute; top:16px; right:16px; width:36px; height:36px; display:grid; place-items:center;
  color:#a9b5cf; background:rgba(255,255,255,.04); border:1px solid var(--edge-soft);
  border-radius:10px; cursor:pointer; transition:.15s;
}
.ce-close:hover:not(:disabled){ color:#fff; background:rgba(255,255,255,.1); }

/* body */
.ce-body{ flex:1; overflow-y:auto; padding:6px 32px 26px; scrollbar-width:thin; scrollbar-color:#2c3a5c transparent; }
.ce-section{ padding-top:26px; }
.ce-section + .ce-section{ margin-top:26px; border-top:1px solid var(--edge-soft); }
.ce-section-head{ display:flex; align-items:center; gap:13px; margin-bottom:18px; }
.ce-section-head h3{ font-size:17px; font-weight:700; letter-spacing:-.01em; }
.ce-icon{
  width:38px; height:38px; display:grid; place-items:center; border-radius:11px;
  color:#6ea0ff; background:rgba(37,99,235,.14); border:1px solid rgba(59,110,240,.25);
}
.ce-stack{ display:flex; flex-direction:column; gap:18px; }
.ce-grid{ display:grid; grid-template-columns:1fr 1fr; gap:18px; align-items:start; }

/* fields */
.ce-field{ display:flex; flex-direction:column; gap:8px; position:relative; min-width:0; }
.ce-label{ font-size:14px; font-weight:600; color:var(--label); }
.ce-req{ color:var(--danger); font-style:normal; margin-left:4px; }
.ce-field input,.ce-field select,.ce-field textarea{
  width:100%; font:inherit; font-size:14.5px; color:var(--text);
  background:var(--input); border:1px solid var(--edge); border-radius:12px;
  padding:13px 16px; outline:none; transition:border-color .15s, box-shadow .15s, background .15s;
}
.ce-field input::placeholder,.ce-field textarea::placeholder{ color:#5d6a85; }
.ce-field input:hover,.ce-field select:hover,.ce-field textarea:hover{ border-color:rgba(90,140,255,.7); }
.ce-field input:focus,.ce-field select:focus,.ce-field textarea:focus{
  border-color:var(--blue-hi); box-shadow:0 0 0 4px rgba(59,130,246,.2); background:#0d121b;
}
.ce-field textarea{ resize:vertical; min-height:110px; line-height:1.55; }
.ce-select{ position:relative; }
.ce-select select{ appearance:none; -webkit-appearance:none; padding-right:42px; cursor:pointer; }
.ce-select select.is-empty{ color:#5d6a85; }
.ce-select option{ background:#1a2132; color:#f2f5fb; }
.ce-select svg{ position:absolute; right:15px; top:50%; transform:translateY(-50%); color:#8fa0c4; pointer-events:none; }
.ce-count{ position:absolute; right:2px; top:0; font-size:12.5px; color:var(--muted); }

/* chips */
.ce-chips{ display:flex; flex-wrap:wrap; gap:10px; }
.ce-chip{
  display:inline-flex; align-items:center; gap:7px; font:inherit; font-size:14px; font-weight:600;
  padding:10px 18px; color:#dfe6f5; background:rgba(16,21,31,.8);
  border:1px solid var(--edge); border-radius:12px; cursor:pointer; transition:.15s;
}
.ce-chip:hover{ border-color:rgba(90,140,255,.85); background:rgba(37,99,235,.12); }
.ce-chip.is-on{
  color:#fff; border-color:var(--blue-hi);
  background:linear-gradient(135deg,#2563eb,#3b82f6); box-shadow:0 6px 18px rgba(37,99,235,.35);
}
.ce-chip:focus-visible,.ce-btn:focus-visible,.ce-close:focus-visible{ outline:2px solid #6ea0ff; outline-offset:2px; }

/* errors */
.ce-error{ display:block; margin-top:6px; font-size:12.5px; color:var(--danger); }
.ce-field.has-error input,.ce-field.has-error select{ border-color:var(--danger); }
.ce-server-error{
  margin-top:22px; padding:13px 16px; font-size:14px; color:#ffb9b3;
  background:rgba(255,107,97,.1); border:1px solid rgba(255,107,97,.4); border-radius:12px;
}

/* footer */
.ce-footer{
  display:flex; gap:12px; justify-content:flex-end; padding:18px 32px 20px;
  border-top:1px solid var(--edge-soft); background:var(--bg);
}
.ce-note{ margin-right:auto; align-self:center; font-size:13px; color:var(--muted); }
.ce-btn{
  display:inline-flex; align-items:center; justify-content:center; gap:9px; font:inherit; font-size:15px; font-weight:700;
  padding:13px 26px; border-radius:12px; border:1px solid transparent; cursor:pointer; transition:.15s;
}
.ce-btn:disabled{ opacity:.65; cursor:not-allowed; }
.ce-btn-ghost{ color:#dfe6f5; background:transparent; border-color:var(--edge); }
.ce-btn-ghost:hover:not(:disabled){ background:rgba(255,255,255,.06); }
.ce-btn-primary{
  color:#fff; min-width:190px; background:linear-gradient(135deg,#1d4fd8,#2f7bf0);
  box-shadow:0 8px 24px rgba(37,99,235,.4);
}
.ce-btn-primary:hover:not(:disabled){ filter:brightness(1.1); transform:translateY(-1px); }
.ce-spinner{ width:16px; height:16px; border-radius:50%; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; animation:ce-spin .7s linear infinite; }

@keyframes ce-fade{ from{opacity:0} to{opacity:1} }
@keyframes ce-rise{ from{opacity:0; transform:translateY(16px) scale(.985)} to{opacity:1; transform:none} }
@keyframes ce-spin{ to{ transform:rotate(360deg) } }
@media (prefers-reduced-motion:reduce){ .ce-overlay,.ce-modal,.ce-spinner{ animation-duration:.01ms; } }

@media (max-width:640px){
  .ce-overlay{ padding:0; align-items:flex-end; }
  .ce-modal{ max-height:94vh; border-radius:20px 20px 0 0; }
  .ce-header,.ce-body,.ce-footer{ padding-left:18px; padding-right:18px; }
  .ce-header h2{ font-size:23px; }
  .ce-grid{ grid-template-columns:1fr; }
  .ce-note{ display:none; }
  .ce-footer .ce-btn{ flex:1; min-width:0; }
}
`;

const COURSES = ["B.Tech", "MBA", "BCA", "MCA", "BBA", "B.Com", "M.Tech", "Other"];
const REQUIREMENTS = ["Campus Placement", "Internship", "Industry Workshop", "Career Program", "Other"];

const EMPTY_FORM = {
  collegeName: "", state: "", city: "", courses: [],
  collegeEmail: "", collegeContact: "",
  tpoName: "", tpoEmail: "", tpoContact: "",
  coordinatorName: "", coordinatorEmail: "", coordinatorContact: "",
  placementStrength: "", internshipStrength: "",
  requirements: [], additionalRequirements: "",
};

const EMAIL_RE = /^[\w.%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PHONE_RE = /^[6-9]\d{9}$/;
const MAX_NOTES = 500;

const Icon = ({ d, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const icons = {
  building: <><path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16" /><path d="M15 9h4a1 1 0 0 1 1 1v11" /><path d="M8 8h3M8 12h3M8 16h3M2 21h20" /></>,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></>,
  people: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.3 2.9-6 6.5-6s6.5 2.7 6.5 6" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.4c2.1.7 3.5 2.6 3.5 5.6" /></>,
  hash: <path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16" />,
  doc: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  chevron: <path d="M6 9l6 6 6-6" />,
};

function Field({ label, required, error, children, className = "" }) {
  return (
    <label className={`ce-field ${className} ${error ? "has-error" : ""}`}>
      <span className="ce-label">{label}{required && <i className="ce-req">*</i>}</span>
      {children}
      {error && <span className="ce-error" role="alert">{error}</span>}
    </label>
  );
}

function ChipGroup({ options, value, onToggle, error }) {
  return (
    <div>
      <div className="ce-chips">
        {options.map((opt) => {
          const on = value.includes(opt);
          return (
            <button type="button" key={opt} className={`ce-chip ${on ? "is-on" : ""}`}
              aria-pressed={on} onClick={() => onToggle(opt)}>
              {on && <Icon d={icons.check} size={14} />}{opt}
            </button>
          );
        })}
      </div>
      {error && <span className="ce-error" role="alert">{error}</span>}
    </div>
  );
}

function Section({ icon, title, required, children }) {
  return (
    <section className="ce-section">
      <header className="ce-section-head">
        <span className="ce-icon"><Icon d={icons[icon]} /></span>
        <h3>{title}{required && <i className="ce-req">*</i>}</h3>
      </header>
      <div className="ce-stack">{children}</div>
    </section>
  );
}

export default function CollegeEnquiryModal({ isOpen, onClose, onSuccess }) {
  const scheduleTimeout = useSafeTimeout();
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setForm(EMPTY_FORM);
      setErrors({});
      setServerError("");
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => e.key === "Escape" && !submitting && onClose();
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", onKey); };
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const set = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    if (errors[name]) setErrors((e) => ({ ...e, [name]: undefined }));
  };
  const onText = (e) => set(e.target.name, e.target.value);
  const onPhone = (e) => set(e.target.name, e.target.value.replace(/\D/g, "").slice(0, 10));
  const onNumber = (e) => set(e.target.name, e.target.value.replace(/\D/g, "").slice(0, 6));
  const toggle = (name, opt) =>
    set(name, form[name].includes(opt) ? form[name].filter((x) => x !== opt) : [...form[name], opt]);

  const validate = () => {
    const e = {};
    const need = (k, msg) => !String(form[k]).trim() && (e[k] = msg);
    need("collegeName", "Enter the college name");
    need("state", "Select a state");
    need("city", "Enter the city");
    if (!form.courses.length) e.courses = "Pick at least one course";
    [["collegeEmail", "college"], ["tpoEmail", "TPO"], ["coordinatorEmail", "coordinator"]].forEach(([k, who]) => {
      if (!form[k].trim()) e[k] = `Enter the ${who} email`;
      else if (!EMAIL_RE.test(form[k].trim())) e[k] = "That email doesn't look right";
    });
    [["collegeContact", "college"], ["tpoContact", "TPO"], ["coordinatorContact", "coordinator"]].forEach(([k, who]) => {
      if (!form[k]) e[k] = `Enter the ${who} phone number`;
      else if (!PHONE_RE.test(form[k])) e[k] = "Use a valid 10-digit mobile number";
    });
    need("tpoName", "Enter the TPO's name");
    need("coordinatorName", "Enter the coordinator's name");
    need("placementStrength", "Enter a number");
    need("internshipStrength", "Enter a number");

    if (form.placementStrength && Number(form.placementStrength) < 1) e.placementStrength = "Enter at least 1";
if (form.internshipStrength && Number(form.internshipStrength) < 1) e.internshipStrength = "Enter at least 1";
    if (!form.requirements.length) e.requirements = "Pick at least one requirement";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (ev) => {
    ev.preventDefault();
    setServerError("");
    if (!validate()) {
      scheduleTimeout(() => {
        document.querySelector(".ce-modal .has-error, .ce-modal .ce-error")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 0);
      return;
    }
    setSubmitting(true);
    try {
      const saved = await createCollegeEnquiry({
        ...form,
        collegeName: form.collegeName.trim(),
        city: form.city.trim(),
        placementStrength: Number(form.placementStrength),
        internshipStrength: Number(form.internshipStrength),
      });
      onSuccess?.(saved);
    } catch (err) {
      setServerError(err?.response?.data?.message || "Couldn't save the enquiry. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ce-overlay">
      <style>{STYLES}</style>

      <button 
      type="button"
      className="ce-backdrop"
      aria-label="Close modal"
      tabIndex={-1}
      onClick={() => !submitting && onClose()}/>
      <dialog
        className="ce-modal"
        open
        aria-modal="true"
        aria-labelledby="ce-title"
      >
        <form onSubmit={handleSubmit} noValidate>
          <div className="ce-header">
            <span className="ce-pill"><Icon d={icons.building} size={15} /> College Enquiry</span>
            <h2 id="ce-title">Add a partner college</h2>
            <p>Fill in the college's details and what they need from Hireshala.</p>
            <button type="button" className="ce-close" onClick={onClose} aria-label="Close" disabled={submitting}>
              <Icon d={icons.close} />
            </button>
          </div>

          <div className="ce-body">
            <Section icon="building" title="College Details">
              <Field label="College / Institution Name" required error={errors.collegeName}>
                <input name="collegeName" value={form.collegeName} onChange={onText}
                  placeholder="e.g. Indian Institute of Technology" autoFocus />
              </Field>
              <div className="ce-grid">
                <Field label="State" required error={errors.state}>
                  <div className="ce-select">
                    <select name="state" value={form.state} onChange={onText} className={form.state ? "" : "is-empty"}>
                      <option value="">Select State</option>
                      {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <Icon d={icons.chevron} size={16} />
                  </div>
                </Field>
                <Field label="City" required error={errors.city}>
                  <input name="city" value={form.city} onChange={onText} placeholder="e.g. Bhopal" />
                </Field>
              </div>
              <div className="ce-field">
                <span className="ce-label">Courses Offered<i className="ce-req">*</i></span>
                <ChipGroup options={COURSES} value={form.courses} onToggle={(o) => toggle("courses", o)} error={errors.courses} />
              </div>
              <div className="ce-grid">
                <Field label="College Email" required error={errors.collegeEmail}>
                  <input type="email" name="collegeEmail" value={form.collegeEmail} onChange={onText} placeholder="info@college.edu" />
                </Field>
                <Field label="College Contact Number" required error={errors.collegeContact}>
                  <input inputMode="numeric" name="collegeContact" value={form.collegeContact} onChange={onPhone} placeholder="9876543210" />
                </Field>
              </div>
            </Section>

            <Section icon="person" title="TPO / Placement Head">
              <Field label="TPO / Placement Head Name" required error={errors.tpoName}>
                <input name="tpoName" value={form.tpoName} onChange={onText} placeholder="e.g. Rajesh Kumar" />
              </Field>
              <div className="ce-grid">
                <Field label="TPO Email" required error={errors.tpoEmail}>
                  <input type="email" name="tpoEmail" value={form.tpoEmail} onChange={onText} placeholder="tpo@college.edu" />
                </Field>
                <Field label="TPO Contact Number" required error={errors.tpoContact}>
                  <input inputMode="numeric" name="tpoContact" value={form.tpoContact} onChange={onPhone} placeholder="9876543210" />
                </Field>
              </div>
            </Section>

            <Section icon="people" title="TPO Coordinator">
              <Field label="Coordinator Name" required error={errors.coordinatorName}>
                <input name="coordinatorName" value={form.coordinatorName} onChange={onText} placeholder="e.g. Anita Sharma" />
              </Field>
              <div className="ce-grid">
                <Field label="Coordinator Email" required error={errors.coordinatorEmail}>
                  <input type="email" name="coordinatorEmail" value={form.coordinatorEmail} onChange={onText} placeholder="coordinator@college.edu" />
                </Field>
                <Field label="Coordinator Contact Number" required error={errors.coordinatorContact}>
                  <input inputMode="numeric" name="coordinatorContact" value={form.coordinatorContact} onChange={onPhone} placeholder="9876543210" />
                </Field>
              </div>
            </Section>

            <Section icon="hash" title="Student Strength">
              <div className="ce-grid">
                <Field label="Students Ready for Placement This Year" required error={errors.placementStrength}>
                  <input inputMode="numeric" name="placementStrength" value={form.placementStrength} onChange={onNumber} placeholder="e.g. 250" />
                </Field>
                <Field label="Students Ready for Internship" required error={errors.internshipStrength}>
                  <input inputMode="numeric" name="internshipStrength" value={form.internshipStrength} onChange={onNumber} placeholder="e.g. 180" />
                </Field>
              </div>
            </Section>

            <Section icon="doc" title="Requirement" required>
              <ChipGroup options={REQUIREMENTS} value={form.requirements} onToggle={(o) => toggle("requirements", o)} error={errors.requirements} />
              <Field label="Additional Requirements">
                <span className="ce-count">{form.additionalRequirements.length}/{MAX_NOTES}</span>
                <textarea name="additionalRequirements" rows={4} maxLength={MAX_NOTES}
                  value={form.additionalRequirements} onChange={onText}
                  placeholder="Tell us more about what your college needs..." />
              </Field>
            </Section>

            {serverError && <div className="ce-server-error" role="alert">{serverError}</div>}
          </div>

          <div className="ce-footer">
            <span className="ce-note">Fields marked * are required</span>
            <button type="button" className="ce-btn ce-btn-ghost" onClick={onClose} disabled={submitting}>Cancel</button>
            <button type="submit" className="ce-btn ce-btn-primary" disabled={submitting}>
              {submitting ? <><span className="ce-spinner" /> Saving...</> : "Submit Enquiry"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}

