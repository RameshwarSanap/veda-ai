import React from "react";

const EMERGENCY_SIGNS = {
  en: [
    ["Pregnancy & Delivery", "Heavy bleeding, severe headache, blurred vision, fits/seizures, fever, reduced baby movement."],
    ["Newborn & Child", "Unresponsive/drowsy, fast or difficult breathing, chest indrawing, unable to feed, blue lips, high fever."],
    ["Heart / Breathing", "Severe chest pain, sudden shortness of breath, fainting, sudden weakness on one side of face or body."],
    ["Injuries & Bites", "Snake bite, suspected poisoning, heavy uncontrolled bleeding, severe burns, choking."],
  ],
  hi: [
    ["गर्भावस्था और प्रसव", "भारी रक्तस्राव, तेज सिरदर्द, धुंधला दिखना, दौरा, तेज बुखार या बच्चे की हलचल कम होना।"],
    ["नवजात और बच्चा", "बेहोशी/अधिक सुस्ती, तेज या कठिन सांस, दूध न पी पाना, होंठ नीले पड़ना, तेज बुखार।"],
    ["हृदय / श्वास", "सीने में तेज दर्द, अचानक सांस फूलना, बेहोशी, चेहरे या शरीर के एक तरफ अचानक कमज़ोरी।"],
    ["चोट और दंश", "सांप का काटना, संदिग्ध ज़हर, अधिक खून बहना, गंभीर जलन या दम घुटना।"],
  ],
  mr: [
    ["गर्भधारणा व प्रसूती", "जास्त रक्तस्त्राव, तीव्र डोकेदुखी, अंधुक दिसणे, झटके येणे, ताप किंवा बाळाची हालचाल कमी होणे."],
    ["नवजात व लहान मूल", "बेशुद्धी/अति सुस्ती, श्वास घेण्यास त्रास, दूध न पिणे, ओठ निळे पडणे, जास्त ताप."],
    ["हृदय / श्वसन", "छातीत दुखणे, अचानक श्वास लागणे, बेशुद्ध पडणे, चेहऱ्यावर किंवा एका बाजूला कमकुवतपणा."],
    ["जखम व दंश", "सर्पदंश, संशयित विषबाधा, न थांबणारा रक्तस्त्राव, गंभीर भाजणे किंवा श्वास गुदमरणे."],
  ],
};

export default function EmergencyView({ ui, uiLang }) {
  const rows = EMERGENCY_SIGNS[uiLang] || EMERGENCY_SIGNS.en;

  return (
    <>
      <div className="page-header">
        <div>
          <h2>{ui.emergencyHeading}</h2>
          <p>{ui.emergencySub}</p>
        </div>
      </div>

      <div className="emergency-hero">
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--danger-text)" }}>
            URGENT REFERRAL HELPLINE (INDIA)
          </div>
          <div style={{ fontSize: 32, fontWeight: 800, color: "var(--danger-text)" }}>
            108 Ambulance
          </div>
          <div style={{ fontSize: 15, color: "var(--text)" }}>
            Proceed immediately to the nearest PHC, CHC, or District Hospital. Do not delay urgent care.
          </div>
        </div>
        <a href="tel:108" className="btn btn-danger" style={{ fontSize: 17, padding: "14px 22px" }}>
          {ui.call108}
        </a>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 14px", fontSize: 19 }}>Red-Flag Warning Signs</h3>
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead>
              <tr>
                <th>Situation</th>
                <th>Warning Signs Requiring Immediate Referral</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([cat, signs]) => (
                <tr key={cat}>
                  <td><strong>{cat}</strong></td>
                  <td>{signs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
