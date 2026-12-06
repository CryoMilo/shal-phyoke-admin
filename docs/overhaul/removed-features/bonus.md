# Bonus tracker, bonus penalty and bonus pooling (DRAFT, not removed yet)

## 1. Purpose

Monthly staff bonuses, worked out from order volume and configured in `bonus_config`.
- **Penalty:** absence "points" logged in `employee_absences` reduce the bonus.
- **Pooling:** the bonus is shared out across staff.
- **Who uses it:** admins. Employees see their results on the Bonus Tracker page.
- **Still in use:** the newest `employee_bonus_log` row is from 2026-12-06. Ask Damian to confirm before removing.

## 2. Screens and routes

- `/bonus-tracker`. Its router entry has no admin check, so any signed-in user can open it.
- The "Bonus Config" tab inside Employee Management.
- Sidebar entries and staff-access entries for both.

## 3. Code

| Kind | Files |
|---|---|
| Store and its test | `src/stores/bonusStore.js`, `src/stores/__tests__/bonusStore.test.js` |
| Components | `src/components/employees/BonusTracker.jsx`, `BonusConfigTab.jsx`, `EmployeeBonusCard.jsx` |
| Probably bonus-only | `PiggyBank.jsx`, `ResetConfirmationModal.jsx` (check before deleting) |
| Code outside the feature that refers to it | `EmployeeManagement.jsx:7,19,45` (the tab)<br>`AbsenceTab.jsx` (points system: `sumAbsencePoints`, "pts" badges, closed-day free pass)<br>`EmployeeTab.jsx:335,359` (wording)<br>`router.jsx`, `Sidebar.jsx`, `StaffAccessSettings.jsx`, `staffAccessStore.js` (route entries)<br>`bonusStore.js:199` reads `app_settings` key `bonus_tracker_reset` |

## 4. Database

| Kind | Details |
|---|---|
| Table `bonus_config` | 1 row<br>FK `created_by` → `auth.users` (ON DELETE SET NULL)<br>RLS: read for authenticated users; write policy checks `user_metadata` (flagged by the security advisor) |
| Table `employee_bonus_log` | 65 rows<br>FK `employee_id` → `employees` (ON DELETE CASCADE)<br>RLS: write policy checks `user_metadata` |
| Function `calculate_monthly_employee_bonuses(p_bonus_month date)` | SECURITY DEFINER, and **callable by anon** (flagged by the advisor) |
| `app_settings` | key `bonus_tracker_reset` |
| Enums | none specific to bonus |
| Cron jobs | none |
| Realtime | none |

## 5. Links to features that stay

- **`employees`:** the cascade foreign key goes away when the table is dropped. No columns on `employees` belong to the bonus.
- **`employee_absences`:** this table stays. **Decision needed:** keep the absence points as plain records, or drop the points concept as well.
- **`orders`:** `bonusStore` reads orders. That is a read only, with no foreign key.

## 6. Data export

To do: export `employee_bonus_log` and `bonus_config` to CSV first.

## 7. Removal steps

To do.
