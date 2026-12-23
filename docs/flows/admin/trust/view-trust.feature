@flow:ADM-TRUST-VIEW @role:admin @ui-verified
Feature: View trust and payout settings
  As a Super Admin I want to see the trust rules, earn-back weights and payout cycle so that I can tune them.

  Background:
    Given I am signed in as a Super Admin and I open the "Trust & Payouts" tab of the Admin console

  Scenario: Admin sees the trust settings
    Then I see "Reward base weights" with "Admission conversion", "Profile completeness", "Profile engagement" and "Lead engagement"
    And I see "Earn-back factors" with "Low cancellations", "College payouts" and "Repeat (days)"
    And I see "Payout cycle" with "Cycle length (days)", "Cycles close hourly" and "Cancellation cycle reset"
    And I see "No payouts recorded" when there are none

  Scenario: Settings cannot load
    Then I see the reason in a message
    And the fields stay empty

  Scenario: Visitor who is not an admin
    Given I am signed out
    When I open the "Trust & Payouts" tab
    Then I am asked to sign in as a Super Admin
