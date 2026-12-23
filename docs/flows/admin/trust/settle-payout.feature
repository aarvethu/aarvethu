@flow:ADM-TRUST-PAYOUT-SETTLE @role:admin @ui-verified
Feature: Settle a payout
  As a Super Admin I want to mark an approved payout as settled so that the cycle can close.

  Background:
    Given I am signed in as a Super Admin and I open the "Trust & Payouts" tab of the Admin console

  Scenario: Admin settles a payout
    When I choose "Settle" on an approved payout
    Then the payout is marked settled

  Scenario: Payout is not approved
    Then "Settle" is not offered

  Scenario: Settling fails
    Given the settlement cannot be saved
    Then I see the reason in a message
    And the payout stays approved
