const fs = require('fs');
const path = require('path');
const { performOCR } = require('./ocrService');
const { getGeminiApiKey } = require('./extractionService');

/**
 * Normalizes text for case-insensitive comparison
 */
const cleanStr = (str) => (str || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Token-based matching: checks if at least a given ratio of tokens from target appear in source
 */
const tokensMatch = (source, target, minRatio = 0.6) => {
  const sTokens = cleanStr(source).split(' ').filter(t => t.length > 1);
  const tTokens = cleanStr(target).split(' ').filter(t => t.length > 1);
  if (tTokens.length === 0) return true;
  let matches = 0;
  for (const token of tTokens) {
    if (sTokens.some(st => st.includes(token) || token.includes(st))) {
      matches++;
    }
  }
  return (matches / tTokens.length) >= minRatio;
};

/**
 * Fallback heuristic comparison using OCR text tokens
 */
const evaluateViaOcrFallback = (rawOcrText, entered) => {
  const ocrClean = cleanStr(rawOcrText);
  const mismatches = [];

  // 1. Name Check
  const nameMatched = tokensMatch(rawOcrText, entered.fullName, 0.6);
  if (!nameMatched) {
    mismatches.push('Name mismatch: Stated officer name was not distinctly recognized on the uploaded ID card.');
  }

  // 2. Officer ID Check
  const idClean = cleanStr(entered.officerId).replace(/\s/g, '');
  const ocrNoSpaces = ocrClean.replace(/\s/g, '');
  const idMatched = idClean.length > 2 && (ocrNoSpaces.includes(idClean) || ocrClean.includes(cleanStr(entered.officerId)));
  if (!idMatched) {
    mismatches.push('Officer ID mismatch: Official ID number was not detected on the uploaded credential.');
  }

  // 3. Department Check
  const deptKeywords = ['legal metrology', 'metrology', 'consumer affairs', 'weights', 'measures', 'controller', 'inspectorate', 'govt', 'government'];
  const hasDeptKeyword = deptKeywords.some(kw => ocrClean.includes(kw));
  const deptMatched = tokensMatch(rawOcrText, entered.department, 0.4) || hasDeptKeyword;
  if (!deptMatched) {
    mismatches.push('Department mismatch: Official issuing department does not align with credential.');
  }

  // 4. Designation Check
  const desigKeywords = ['inspector', 'officer', 'controller', 'compliance', 'assistant controller', 'deputy controller'];
  const hasDesigKeyword = desigKeywords.some(kw => ocrClean.includes(kw));
  const desigMatched = tokensMatch(rawOcrText, entered.designation, 0.5) || hasDesigKeyword;
  if (!desigMatched) {
    mismatches.push('Designation mismatch: Official rank or designation could not be verified on the ID.');
  }

  const matchCount = [nameMatched, idMatched, deptMatched, desigMatched].filter(Boolean).length;
  const matchScore = Math.round((matchCount / 4) * 100);

  let status = 'REVIEW REQUIRED';
  if (matchScore >= 75) {
    status = 'MATCH';
  } else if (matchScore <= 25) {
    status = 'MISMATCH';
  }

  const explanation = status === 'MATCH'
    ? 'OCR token analysis confirmed alignment of officer name, ID number, and issuing department.'
    : status === 'MISMATCH'
    ? 'Significant discrepancies detected between entered officer profile and uploaded identity document.'
    : 'Partial document match detected. Manual administrative review required to verify credential validity.';

  return {
    status,
    mismatches,
    matchScore,
    nameMatch: nameMatched,
    officerIdMatch: idMatched,
    departmentMatch: deptMatched,
    designationMatch: desigMatched,
    explanation,
    extractedData: {
      name: entered.fullName,
      officerId: entered.officerId,
      department: entered.department,
      designation: entered.designation,
      rawText: rawOcrText.substring(0, 500)
    }
  };
};

/**
 * Call Gemini Multimodal API to compare uploaded ID against entered credentials
 */
const evaluateViaGemini = async (imagePath, rawOcrText, entered, apiKey) => {
  const ext = path.extname(imagePath).toLowerCase();
  let mimeType = 'image/jpeg';
  if (ext === '.png') mimeType = 'image/png';
  if (ext === '.webp') mimeType = 'image/webp';

  const base64Data = fs.readFileSync(imagePath).toString('base64');

  const prompt = `You are an official Identity Verification Auditor for the Department of Legal Metrology.
A user has submitted an official identity document to register as an authorized Metrology Inspector.

ENTERED OFFICER CREDENTIALS:
- Full Name: "${entered.fullName || ''}"
- Official Officer ID: "${entered.officerId || ''}"
- Department: "${entered.department || ''}"
- Designation: "${entered.designation || ''}"
- Official Email: "${entered.officialEmail || ''}"

OCR RAW TRANSCRIPTION:
"${rawOcrText || ''}"

TASK:
Examine the official credential photo and the OCR transcript. Compare the entered information against the printed details on the identity card.
Check specifically for:
1. Name match (allow minor honorifics or middle name variations, but detect completely different individuals).
2. Officer ID / Badge / Registration number match.
3. Department / Ministry match (e.g. Legal Metrology, Weights & Measures, Consumer Affairs, State Govt).
4. Designation match (e.g. Inspector, Senior Inspector, Compliance Officer, Controller).

Classify overall status as strictly one of:
- "MATCH": The card matches the entered identity details.
- "MISMATCH": Clear contradictions detected (e.g., mismatched name, wrong person, or different ID number).
- "REVIEW REQUIRED": Blurry, obscured, handwritten, or partially readable card requiring administrative discretion.

Return ONLY a valid JSON object matching this exact schema (no markdown, no backticks):
{
  "status": "MATCH",
  "mismatches": [],
  "matchScore": 95,
  "nameMatch": true,
  "officerIdMatch": true,
  "departmentMatch": true,
  "designationMatch": true,
  "explanation": "Official ID clearly matches entered officer name and badge number.",
  "extractedData": {
    "name": "name found on ID card",
    "officerId": "officer ID found on card",
    "department": "department found on card",
    "designation": "designation found on card"
  }
}`;

  const CANDIDATE_MODELS = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-2.5-flash', 'gemini-1.5-pro'];

  for (const model of CANDIDATE_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              {
                inline_data: {
                  mime_type: mimeType,
                  data: base64Data
                }
              },
              { text: prompt }
            ]
          }],
          generationConfig: {
            temperature: 0.1,
            response_mime_type: 'application/json'
          }
        })
      });

      if (!res.ok) {
        continue;
      }

      const data = await res.json();
      const contentText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!contentText) continue;

      let cleaned = contentText.trim();
      if (cleaned.startsWith('```')) {
        cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      }

      const parsed = JSON.parse(cleaned);
      if (parsed && (parsed.status === 'MATCH' || parsed.status === 'MISMATCH' || parsed.status === 'REVIEW REQUIRED')) {
        return {
          status: parsed.status,
          mismatches: Array.isArray(parsed.mismatches) ? parsed.mismatches : [],
          matchScore: typeof parsed.matchScore === 'number' ? parsed.matchScore : (parsed.status === 'MATCH' ? 95 : parsed.status === 'MISMATCH' ? 20 : 60),
          nameMatch: Boolean(parsed.nameMatch),
          officerIdMatch: Boolean(parsed.officerIdMatch),
          departmentMatch: Boolean(parsed.departmentMatch),
          designationMatch: Boolean(parsed.designationMatch),
          explanation: parsed.explanation || 'Gemini verified official identity card details against entered officer credentials.',
          extractedData: {
            name: parsed.extractedData?.name || entered.fullName,
            officerId: parsed.extractedData?.officerId || entered.officerId,
            department: parsed.extractedData?.department || entered.department,
            designation: parsed.extractedData?.designation || entered.designation,
            rawText: rawOcrText.substring(0, 500)
          }
        };
      }
    } catch (err) {
      console.warn('Gemini ID verification attempt warning:', err.message);
    }
  }

  return null;
};

/**
 * Main function to verify officer identity credential
 */
const verifyOfficerIdentity = async (imagePath, enteredDetails) => {
  let rawOcrText = '';
  try {
    rawOcrText = await performOCR(imagePath);
  } catch (ocrErr) {
    console.warn('Officer ID OCR warning:', ocrErr.message);
  }

  const apiKey = getGeminiApiKey();
  let result = null;

  if (apiKey && apiKey !== 'your_api_key_here' && apiKey.trim().length > 10) {
    try {
      result = await evaluateViaGemini(imagePath, rawOcrText, enteredDetails, apiKey);
    } catch (gErr) {
      console.warn('Gemini verification fallback to OCR:', gErr.message);
    }
  }

  if (!result) {
    result = evaluateViaOcrFallback(rawOcrText, enteredDetails);
  }

  result.evaluatedAt = new Date();
  return result;
};

module.exports = {
  verifyOfficerIdentity
};
