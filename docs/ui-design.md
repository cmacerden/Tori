# Tori UI design concepts

Status: Discovery in progress. These concepts capture the direction discussed so far; details remain open for exploration.

## Overall feel

Tori should feel trustworthy, clean, and easy to use, with a school or classroom setting. It should have its own identity rather than resemble Google Classroom. The intended experience is friendly and calm, without making online exams feel intimidating.

## Visual direction

A modern study-space feel is the current direction. Rounded corners, generous spacing, clear headings, and restrained icons should make the interface approachable and easy to navigate. Typography and component styling remain to be decided.

### Color guide

| Use | Color | Hex |
| --- | --- | --- |
| Page background | Warm ivory | `#FCF8F5` |
| Cards and surfaces | White | `#FFFFFF` |
| Primary buttons and selected navigation | Dusty rose | `#985F5C` |
| Highlighted backgrounds | Soft peach | `#F8E1D9` |
| Main text | Cocoa | `#463532` |
| Secondary text | Warm grey | `#82736E` |
| Borders | Pale warm grey | `#EEE4DE` |
| Positive status text | Deep teal | `#287D79` |
| Positive status background | Soft mint | `#DDF1EB` |

During exams, the interface should be especially quiet: questions take center stage, with a small, clear monitoring indicator and straightforward warnings.

## Sample interface reference

Use the [Figma classroom interface exploration](https://www.figma.com/design/IDoq0PH5vUvr8BW2fJJaje/Tori-%E2%80%94-UI-explorations?node-id=23-3) as a visual guide. It shows a teacher dashboard with a compact sidebar, a warm welcome banner, pastel subject accents on class cards, and recent activity. Its example exam screen uses a focused question card, a progress panel, and a clearly labeled monitoring status. These are reference concepts to discuss, not an approval of every example feature or piece of copy.

The classroom-oriented teacher dashboard direction is approved: use the compact navigation, welcoming overview, subject-colored class cards, and recent activity as the starting point. Refine specific content and actions as the design develops. Tori's version 1 presence remains the logo and small status indicator; the full-body welcome illustration shown in the reference and preview is not yet an agreed version 1 feature.

The student dashboard direction is also approved: highlight an available exam, followed by class cards and recent activity, with an easy-to-find Join a class action. Exam details and readiness checks come before starting a monitored attempt. Show grades only after the teacher releases them. Refine the handling of multiple available exams and empty states as the design develops.

For a first-time student who has not joined a class, show a friendly welcome, a prominent **Join a class** action, and a brief explanation that their teacher provides the class code. Students then access both built-in quizzes and Google Forms monitoring sessions through their class. The existing plan does not include a separate session code.

## Tori the owl

Tori is an owl and the product logo. The [Figma reference](https://www.figma.com/proto/IDoq0PH5vUvr8BW2fJJaje/Tori-%E2%80%94-UI-explorations?node-id=17-2) shows her with dusty rose feathers, cream accents, expressive hazel eyes, and a cocoa outline. It includes both a full-body mascot and a compact owl face. The reference describes the full-body version as warm and welcoming, and the face as suitable for small spaces.

Reserve a clear placeholder for Tori's owl logo in interface mockups until the logo artwork is available for use.

In version 1, she also serves as a small monitoring status indicator:

- **Monitoring active:** Tori is awake, accompanied by a clear text label.
- **Session ended:** Tori is asleep or has closed eyes, accompanied by a clear text label.
- **Monitoring interrupted:** Keep Tori awake while the session remains active and show a separate interruption warning. Do not imply that monitoring is confirmed during the gap.

In a future version, Tori may be developed further as a guide throughout the app. That role is outside version 1.

## Welcome page content review

The standalone `welcome-site` is a draft welcome page, separate from the future login page. Its content introduces Tori, the teacher and student experiences, exam monitoring, and the product's boundaries. It already mentions the Chrome extension requirement, excludes webcam, microphone, and screen recording, and explains that teachers review flags rather than receiving automatic cheating verdicts.

Recommended content improvements for a later revision:

- Provide clear **Log in** and new-user entry points when the account experience is available. The current buttons open a classroom preview.
- Link to extension installation and readiness guidance before exams. The planned no-cost pilot uses manual installation.
- Explain near the “always-on” messaging that monitoring applies only during an active exam session.
- Link to a fuller privacy explanation when available, including who can see reports and how long data is retained, consistent with the product design.
- Make the draft or prototype status clear alongside calls to action until the advertised account and monitoring features are connected.

These are content recommendations, not changes to the draft or a rendered-layout review.

## Account page reference implementation

On 2026-11-25, the user requested an exact implementation of the Figma login and sign-up frames (43:2 and 43:27), including their full-body owl welcome artwork. This approves that artwork for those two account pages; dashboard mascot use remains open. Their Nunito typography, card dimensions, spacing and assets are implemented, with a stacked layout for narrow screens. Verification evidence is recorded in [implementation progress](implementation-progress.md).
