@flow:ADM-TRUST-PAYOUT-APPROVE @role:admin @ui-verified
Feature: Approve a payout
  As a Super Admin I want to approve a college payout so that it can be settled.

  Background:
    Given I am signed in as a Super Admin and I open the "Trust & Payouts" tab of the Admin console

  Scenario: Admin approves a payout
    When I choose "Approve" on a pending payout
    Then the payout moves to approved

  Scenario: No payouts waiting
    Then I see "No payouts recorded"

  Scenario: Approving fails
    Given the approval cannot be saved
    Then I see the reason in a message
    And the payout stays pending
