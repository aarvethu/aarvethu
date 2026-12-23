@flow:COLL-BILLING-INVOICE @role:college @ui-verified
Feature: View a billing invoice
  As a college partner I want to open an invoice so that I can check a purchase or a sponsored-click charge.

  Background:
    Given I am signed in as a college partner and I open the "Billing" tab of the college console

  Scenario: College opens an invoice
    When I choose "View" or "Invoice" on a row in "Invoices"
    Then the invoice opens with its number, "Issued" date, "Credits", "Amount", "Status" and "Txn ID"
    And the status shows "Paid · sandbox" for a paid invoice

  Scenario: No invoices yet
    Then I see "No invoices yet" with "Credits purchases appear here."

  Scenario: College reads fee settlement and payouts
    Then I see "Fee settlement — earnings" with "No earnings yet" and "Application-fee shares appear here once students pay." when empty
    And I see "Payouts" marked "Read-only" with "AARVETHU Super Admin releases each weekly cycle. Read-only."
    And I can download a "Monthly consolidated statement" for a chosen month
