import { useState } from "react";
import { X } from "lucide-react";
import toast from "react-hot-toast";

export default function AddUserModal({ isOpen, onClose, onAddUser }) {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    mobileNo: "",
    gender: "Female",
    passingYear: "2024",
    currentState: "Madhya Pradesh",
    currentCity: "Bhopal",
    collegeName: "",
    degree: "B.Tech",
    whichRoleLookingFor: "Software Developer",
    opportunities: "Internship",
    openToWork: "Yes",
  });

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    const nextValue = name === "mobileNo" ? value.replace(/\D/g, "").slice(0, 10) : value;
    setFormData((prev) => ({ ...prev, [name]: nextValue }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim() || !formData.mobileNo.trim()) {
      toast.error("Please fill in required candidate details");
      return;
    }
    if (!/^\d{10}$/.test(formData.mobileNo.trim())) {
      toast.error("Mobile number must be exactly 10 digits.");
      return;
    }

    const randArr = new Uint32Array(1);
    crypto.getRandomValues(randArr);
    const uniqueId = `HRS${10000 + (randArr[0] % 90000)}`;
    const newCandidate = {
      ...formData,
      id: uniqueId,
      uniqueId,
      sNo: 1,
      status: "Complete Profile",
      profileCompleted: true,
      profilePercentage: 100,
      createdAt: new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
      lastLogin: "Just now",
    };

    onAddUser(newCandidate);
    toast.success(`Candidate ${newCandidate.name} added successfully`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs font-['Inter',sans-serif]">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200/90 w-full max-w-xl overflow-hidden animate-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-900">Add New Candidate</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="add-user-name" className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
              <input
                id="add-user-name"
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Candidate full name"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                required
              />
            </div>

            <div>
              <label htmlFor="add-user-email" className="block text-xs font-semibold text-slate-700 mb-1">Email ID *</label>
              <input
                id="add-user-email"
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="candidate@example.com"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                required
              />
            </div>

            <div>
              <label htmlFor="add-user-mobile" className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number *</label>
              <input
                id="add-user-mobile"
                type="tel"
                name="mobileNo"
                value={formData.mobileNo}
                onChange={handleChange}
                maxLength={10}
                inputMode="numeric"
                placeholder="10-digit mobile"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                required
              />
            </div>

            <div>
              <label htmlFor="add-user-gender" className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
              <select
                id="add-user-gender"
                name="gender"
                value={formData.gender}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500 bg-white"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label htmlFor="add-user-city" className="block text-xs font-semibold text-slate-700 mb-1">Current City</label>
              <input
                id="add-user-city"
                type="text"
                name="currentCity"
                value={formData.currentCity}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="add-user-state" className="block text-xs font-semibold text-slate-700 mb-1">Current State</label>
              <input
                id="add-user-state"
                type="text"
                name="currentState"
                value={formData.currentState}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="add-user-college" className="block text-xs font-semibold text-slate-700 mb-1">College Name</label>
              <input
                id="add-user-college"
                type="text"
                name="collegeName"
                value={formData.collegeName}
                onChange={handleChange}
                placeholder="College / Institute"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="add-user-degree" className="block text-xs font-semibold text-slate-700 mb-1">Degree</label>
              <input
                id="add-user-degree"
                type="text"
                name="degree"
                value={formData.degree}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-all active:scale-95"
            >
              Create Account
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

