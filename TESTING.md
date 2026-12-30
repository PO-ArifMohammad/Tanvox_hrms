# HRM Portal: tester guide

Use made-up details while testing. Do not enter real Aadhaar, PAN or bank numbers.

## Getting your login

Nobody signs themselves up. Each login is created by the person above, who gives you a
temporary password. You must change it at first sign-in.

| Created by | Creates |
| --- | --- |
| Super Admin | company and CEO |
| CEO | CFO, COO, CTO, CIO |
| COO | HR Manager |
| HR Manager | everyone else |

Set up in that order. "Forgot password" works only once e-mail (SMTP) is configured;
until then, ask whoever created your login to reset it.

## Everyone

- [ ] Sign in, change the temporary password, sign out, sign in again
- [ ] A wrong password is refused (5 wrong tries lock the account for 15 minutes)
- [ ] Profile: change mobile and address
- [ ] Attendance: check in, take a break, resume, check out
- [ ] Attendance: request a correction for a past day
- [ ] Leave: apply (full day, half day), see the balance, cancel a request
- [ ] Tasks: create, move, comment
- [ ] Tickets: raise one, reply, follow it to closed
- [ ] Meetings: accept or decline an invite
- [ ] Announcements and notifications appear
- [ ] Try it on a phone

## By role

| Role | Also test |
| --- | --- |
| Super Admin | register a company, create the CEO login, change plan, suspend and reactivate, audit log |
| CEO | create CFO, COO, CTO, CIO logins; approve payroll and expenses; reports |
| CFO | approve payroll and expenses; payroll reports |
| COO | create the HR Manager login; payroll reports |
| CTO, CIO | team, projects, tasks |
| HR Manager | departments, designations, holidays, leave types; add and import employees; approve leave; run and disburse payroll |
| Project Manager, Project Lead | create a project, add members, set a PIN, assign tasks |
| Team Lead, BDM | approve the team's leave and attendance corrections |
| Production Officer | team, attendance, tasks |
| BDE, Marketing, Digital Marketing, Sales, Employee | the "Everyone" list, payslip, tax choice |

You should **not** see pages outside your role. Report it if you do.

## Reporting a bug or a requirement

Copy this, one per item:

```
Type: Bug / Requirement
Your role:
Page:
Steps:
Expected:
What happened:
Screenshot:
Device and browser:
Priority: Blocker / High / Normal / Low
```
