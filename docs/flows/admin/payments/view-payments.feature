@flow:ADM-PAYMENTS-VIEW @role:admin @ui-verified
Feature: View payments
  As a Super Admin I want to see payments and refund requests so that I can settle them correctly.

  Background:
    Given I am signed in as a Super Admin and I open the "Payments" tab of the Admin console

  Scenario: Admin sees payments
    Then I see the payments and refund requests with their amounts and status

  Scenario: No payments yet
    Then the list shows an empty message
    And no error is shown

  Scenario: Refund requests are listed
    Then each refund request shows the student, application, amount and status
