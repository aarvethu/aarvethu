@flow:COLL-BILLING-TOPUP @role:college @ui-verified
Feature: Buy college credits
  As a college partner I want to top up my college credits so that I can reveal students, sponsor placements and grow.

  Background:
    Given I am signed in as a college partner and I open the "Billing" tab of the college console

  Scenario: College tops up credits
    Then I see "Billing & Credits" with "Billing period" options "This month", "Last 3 months", "This financial year" and "All time"
    And I see "Credits balance", "Shared sandbox wallet", "Credits spent" and "Credits purchased"
    When I choose "Top up credits", enter an amount and confirm
    Then my credits balance increases
    And a new invoice is written under "Invoices"

  Scenario: College tops up with an invalid amount
    When I enter zero or leave the amount empty
    Then the top-up is not started
    And I see what is needed

  Scenario: Top-up fails
    Given the payment cannot be completed
    Then I see the reason with "Retry"
    And my balance stays the same

  Scenario: College reads the ledger
    Then I see the "Credits ledger" with "Date", "Type", "Description", "Reference", "Credits", "Balance after" and "Invoice"
    And when empty I see "No credits activity yet" with "Top up credits or unlock a student contact to see ledger rows here."
