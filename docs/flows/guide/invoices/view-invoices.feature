@flow:GUIDE-INVOICES-VIEW @role:guide @ui-verified
Feature: View guide invoices
  As a guide I want to see the invoices AARVETHU has raised so that I can check what I owe.

  Background:
    Given I am signed in as a guide and I open the "Student Connect" tab of the guide console

  Scenario: Guide sees payable invoices
    Then I see "Payable invoices"
    And each invoice shows its number, date, amount and status

  Scenario: No invoices
    Given AARVETHU has not billed me
    Then I see "No invoices"
    And I see "Invoices appear here when AARVETHU bills your admissions."

  Scenario: Invoices cannot be loaded
    Then I see "Loading…" and then a short failure message
    And no invoice details are shown
