import assert from "node:assert/strict";
import test from "node:test";
import { acquisitionTouch, publicGrowthPath, sanitizeTouch, validGrowthId, growthFailureCategory, sameGrowthOrigin } from "./growth.ts";
import { growthConsent, growthVisitor, visitorCookie, growthHash, growthCountry } from "./growthServer.ts";
import { LOCALES, localizedPath } from "../i18n/config.ts";

test("all supported languages keep public analytics paths and suppress private routes", () => {
  for (const locale of LOCALES) {
    for (const path of ["/", "/pricing", "/workspace", "/help", "/essay-rubric-checker", "/blog", "/blog/assignment-requirements-checklist", "/blog/descriptive-vs-critical-analysis", "/blog/quiz-generator-from-notes", "/blog/reflective-writing-what-so-what-now-what", "/blog/lab-report-discussion-example", "/blog/compare-essay-drafts-with-rubric", "/blog/discussion-board-response-example"]) {
      const url = localizedPath(path, locale) + "?email=private&checkout_session_id=secret#assignment";
      assert.equal(publicGrowthPath(url), path, `${locale}: ${path}`);
      assert.equal(acquisitionTouch("https://rubricheck.com" + url, "").landing, path);
    }
    for (const path of ["/admin", "/billing/restore", "/api/analytics", "/workspace/private"]) {
      const prefix = locale === "en" ? "" : `/${locale}`;
      assert.equal(publicGrowthPath(prefix + path), "unknown", `${locale}: ${path}`);
    }
  }
  assert.equal(publicGrowthPath("/vi-private/pricing"), "unknown");
  assert.equal(publicGrowthPath("/unsupported/pricing"), "unknown");
});

test("the calculator keeps its own landing path without scores or query parameters", () => {
  const path = "/blog/rubric-score-calculator";
  const touch = acquisitionTouch("https://rubricheck.com" + path + "?score=75#score-calculator", "https://www.google.com/");
  assert.equal(touch.source, "google");
  assert.equal(touch.landing, path);
  assert.equal(JSON.stringify(touch).includes("75"), false);
});

test("quiz landing attribution is public in every locale without exposing queries or private quiz routes", () => {
  for (const locale of LOCALES) {
    const prefix = locale === "en" ? "" : `/${locale}`;
    const landing = `${prefix}/ai-quiz-generator`;
    const touch = acquisitionTouch(`https://rubricheck.com${landing}?email=private&quiz=secret#source`, "https://www.google.com/search?q=private");
    assert.equal(publicGrowthPath(landing), "/ai-quiz-generator");
    assert.deepEqual(touch, { source: "google", medium: "organic", campaign: "unknown", landing: "/ai-quiz-generator", referrer: "google.com" });
    assert.equal(publicGrowthPath(`${landing}/private?quiz=secret`), "unknown");
    assert.equal(publicGrowthPath(`${prefix}/quizzes?view=create&from=secret`), "unknown");
  }
});

test("attribution drops PII, secrets, private paths and arbitrary campaign values",()=>{
  const touch=acquisitionTouch("https://rubricheck.com/?utm_source=student@example.com&utm_campaign=secret_person&utm_medium=email&assignment=secret&checkout_session_id=cs_live_secret#private","https://student.example.com/private?email=student@example.com");
  assert.deepEqual(touch,{source:"unknown",medium:"email",campaign:"unknown",landing:"/",referrer:"other"});
  assert.equal(JSON.stringify(touch).includes("student"),false);
  assert.equal(publicGrowthPath("/api/workspace/private"),"unknown");
  assert.equal(publicGrowthPath("/ko/workspace?evaluation_id=private&checkout_session_id=secret"),"/workspace");
  assert.equal(publicGrowthPath("/ms/pricing?email=secret"),"/pricing");
  assert.equal(sanitizeTouch({source:"google",landing:"/private",email:"secret"}).landing,"unknown");
});
test("acquisition distinguishes organic, approved UTM, direct and unknown referrals",()=>{
  assert.equal(acquisitionTouch("https://rubricheck.com/","https://www.google.com.my/search?q=secret").source,"google");
  assert.equal(acquisitionTouch("https://rubricheck.com/?utm_source=reddit&utm_medium=social&utm_campaign=malaysia-students","").campaign,"malaysia-students");
  assert.equal(acquisitionTouch("https://rubricheck.com/","https://rubricheck.com/pricing").source,"direct");
});
test("automatic analytics requires no opt-in but honors saved refusals, DNT and GPC",()=>{
  assert.equal(growthConsent(new Request("http://localhost")),true);
  assert.equal(growthConsent(new Request("http://localhost",{headers:{cookie:"rubricheck_analytics=denied"}})),false);
  for(const signal of ["dnt","sec-gpc"]) {
    assert.equal(growthConsent(new Request("http://localhost",{headers:{[signal]:"1"}})),false);
    assert.equal(growthConsent(new Request("http://localhost",{headers:{cookie:"rubricheck_analytics=granted",[signal]:"1"}})),false);
  }
  assert.equal(growthConsent(new Request("http://localhost",{headers:{cookie:"rubricheck_analytics=granted"}})),true);
});
test("same-origin validation handles Next internal rewrites but rejects cross-site and absent origins",()=>{
  assert.equal(sameGrowthOrigin(new Request("http://localhost:3119/api/analytics",{headers:{host:"127.0.0.1:3119",origin:"http://127.0.0.1:3119"}})),true);
  assert.equal(sameGrowthOrigin(new Request("http://localhost/api/analytics",{headers:{host:"rubricheck.com",origin:"https://rubricheck.com"}})),true);
  assert.equal(sameGrowthOrigin(new Request("https://rubricheck.com/api/analytics",{headers:{origin:"https://evil.example"}})),false);
  assert.equal(sameGrowthOrigin(new Request("https://rubricheck.com/api/analytics")),false);
});
test("visitor identity is signed, expires and cannot be forged or used after opting out",()=>{
  const keys=["GROWTH_HASH_SECRET","GROWTH_ANALYTICS_ENABLED","SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY"];
  const old=keys.map(k=>process.env[k]);
  try {
    process.env.GROWTH_HASH_SECRET="test-secret";process.env.GROWTH_ANALYTICS_ENABLED="true";process.env.SUPABASE_URL="http://localhost";process.env.SUPABASE_SERVICE_ROLE_KEY="test";
    const id="55555555-5555-4555-8555-555555555555";
    const request=(value:string,allowed=true)=>new Request("http://localhost",{headers:{cookie:`rubricheck_growth=${value}; ${allowed?"":"rubricheck_analytics=denied"}`}});
    const token=visitorCookie(id);
    assert.equal(growthVisitor(request(token)),id);
    assert.equal(growthVisitor(request(token.replace("55555555","66666666"))),null);
    assert.equal(growthVisitor(request(visitorCookie(id,0))),null);
    assert.equal(growthVisitor(request(token,false)),null);
    assert.equal(growthHash("account:student@example.com").includes("student"),false);
    assert.equal(validGrowthId("private assignment"),false);
  } finally {keys.forEach((k,i)=>{if(old[i]===undefined)delete process.env[k];else process.env[k]=old[i];});}
});
test("failures are classified without storing server messages",()=>{
  assert.equal(growthFailureCategory(504,"RUBRIC_STRUCTURE_FAILED"),"server");
  assert.equal(growthFailureCategory(503,"RUBRIC_STRUCTURE_FAILED"),"server");
  assert.equal(growthFailureCategory(429,"TRIAL_LIMIT_REACHED"),"access");
  assert.equal(growthFailureCategory(400,"FILE_PARSE_FAILED"),"validation_file");
  assert.equal(growthFailureCategory(400,"RUBRIC_STRUCTURE_FAILED"),"validation_rubric");
  assert.equal(growthFailureCategory(400,"RUBRIC_INCOMPLETE"),"validation_rubric");
  assert.equal(growthFailureCategory(400,"RUBRIC_POINTS_CONFLICT"),"validation_rubric");
  assert.equal(growthFailureCategory(400,"MISSING_INPUT"),"validation_input");
  assert.equal(growthFailureCategory(409,"TRIAL_PENDING"),"validation_pending");
  assert.equal(growthFailureCategory(400,"PRIVATE USER INPUT"),"validation_other");
  const prior=process.env.VERCEL;delete process.env.VERCEL; assert.equal(growthCountry(new Request("http://localhost",{headers:{"x-vercel-ip-country":"MY"}})),"unknown"); if(prior!==undefined)process.env.VERCEL=prior;
});
