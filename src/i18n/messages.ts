// English source messages are the stable fallback. Each entry supplies Korean and Malay.
import { core } from "./core";
import { errors } from "./errors";
import { extras } from "./extras";
import { billing } from "./billing";
import { legal } from "./legal";
import { growth } from "./growth";
import { saas } from "./saas";
import { entry } from "./entry";
import { onboarding } from "./onboarding";
export const messages: Record<string, readonly [string, string]> = { ...core, ...errors, ...extras, ...billing, ...legal, ...growth, ...saas, ...onboarding, ...entry,
  "Compare versions": ["버전 비교", "Bandingkan versi"],
  "Choose a shorter file": ["더 짧은 파일 선택", "Pilih fail yang lebih pendek"],
  "Edit text": ["텍스트 수정", "Edit teks"],
  "Paste a shorter section": ["짧은 부분만 붙여넣기", "Tampal bahagian yang lebih pendek"],
  "Only the pasted text will be checked. Choose File to return to your upload.": ["붙여넣은 내용만 채점해요. 원래 파일로 돌아가려면 파일을 선택하세요.", "Hanya teks yang ditampal akan disemak. Pilih Fail untuk kembali ke fail yang dimuat naik."],
  "Add your rubric or choose No rubric to use general criteria.": ["채점 기준표를 입력해 주세요. 기준표가 없다면 ‘기준표 없음’을 선택해 일반 기준으로 채점할 수 있어요.", "Masukkan rubrik anda atau pilih Tiada rubrik untuk menggunakan kriteria umum."],
  "Estimate based on listed criteria only. The weights add up to {sum}% and the rubric shows {total} marks. We used the original weights and converted the result to a score out of 100.": [
    "기재된 항목 기준 추정치입니다. 항목별 가중치 합계는 {sum}%이고 표기 총점은 {total}점입니다. 원래 가중치를 유지해 기재된 항목만 100점 만점으로 환산했습니다.",
    "Anggaran ini berdasarkan kriteria yang disenaraikan sahaja. Jumlah wajaran ialah {sum}% dan jumlah pada rubrik ialah {total} markah. Wajaran asal dikekalkan dan keputusan ditukar kepada skala 100 markah."],
  "Estimate based on listed criteria only. The rows add up to {sum} points and the rubric shows {total}. We kept each row’s points and converted the result to a score out of 100.": [
    "기재된 항목 기준 추정치입니다. 항목별 배점 합계는 {sum}점이고 표기 총점은 {total}점입니다. 각 항목의 원래 배점을 유지해 100점 만점으로 환산했습니다.",
    "Anggaran ini berdasarkan kriteria yang disenaraikan sahaja. Jumlah markah kriteria ialah {sum} dan jumlah pada rubrik ialah {total}. Markah asal setiap kriteria dikekalkan dan keputusan ditukar kepada skala 100 markah."],
  "Earlier version": ["이전 버전", "Versi terdahulu"],
  "Later version": ["이후 버전", "Versi kemudian"],
  "These versions use different criteria or scoring settings. Open each result separately.": ["평가 항목이나 채점 설정이 서로 다릅니다. 각 결과를 따로 확인하세요.", "Kriteria atau tetapan pemarkahan berbeza. Buka setiap keputusan secara berasingan."],
  "Revision report": ["수정 보고서", "Laporan semakan"],
  "Revision report (.docx)": ["수정 보고서(.docx)", "Laporan semakan (.docx)"],
  "My revision": ["수정 내용", "Pindaan saya"],
  "Download revision report (.docx)": ["수정 보고서 다운로드(.docx)", "Muat turun laporan semakan (.docx)"],
  "Uses the original feedback language. No extra credit required.": ["최초 피드백 언어로 제공되며 크레딧이 추가로 차감되지 않습니다.", "Menggunakan bahasa maklum balas asal. Tiada kredit tambahan diperlukan."],
  "Could not download the report. Try again.": ["보고서를 다운로드하지 못했습니다. 다시 시도하세요.", "Laporan tidak dapat dimuat turun. Cuba lagi."],
  "Get all three priorities, detailed feedback and space for your edits. Upgrading an eligible free result keeps your score and uses no credit.": ["수정 우선순위 3가지와 상세 피드백을 확인하고 직접 수정 내용을 기록하세요. 업그레이드 가능한 무료 결과는 기존 점수를 유지하며 크레딧 차감 없이 전환됩니다.", "Dapatkan tiga keutamaan, maklum balas terperinci dan ruang untuk suntingan. Menaik taraf keputusan percuma yang layak mengekalkan markah tanpa menggunakan kredit."],
  "Each detailed result includes an editable Word revision report.": ["상세 결과마다 편집 가능한 Word 수정 보고서가 제공됩니다.", "Setiap keputusan terperinci merangkumi laporan semakan Word yang boleh disunting."],
  "Renews automatically until canceled.": ["해지할 때까지 자동 갱신됩니다.", "Diperbaharui secara automatik sehingga dibatalkan."],
  "About {price} per evaluation": ["평가 1회당 약 {price}", "Kira-kira {price} setiap penilaian"],
  "Rubric point adjustments": ["루브릭 감점·가산점", "Pelarasan mata rubrik"],
  "Criterion range totals {low}-{high}, plus rubric adjustments {adjustment}, divided by the base rubric total {total} x 100, give {range} / 100 (bounded to 0-100). Bonus and deduction rules do not increase the base total.": [
    "항목별 범위 합계 {low}-{high}에 루브릭 감점·가산점 {adjustment}를 적용하고 기본 총점 {total}로 나눈 뒤 100을 곱하면 {range} / 100입니다(0~100 범위). 가산점과 감점은 기본 총점을 늘리지 않습니다.",
    "Jumlah julat kriteria {low}-{high}, ditambah pelarasan rubrik {adjustment}, dibahagi jumlah asas rubrik {total} x 100, memberikan {range} / 100 (dihadkan kepada 0-100). Bonus dan potongan tidak menambah jumlah asas.",
  ],
};
