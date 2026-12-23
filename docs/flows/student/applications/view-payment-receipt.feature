@flow:STU-APPS-RECEIPT @role:student @ui-verified
Feature: View a payment receipt
  As a student I want to view and download my payment receipt so that I have proof of what I paid.

  Background:
    Given I am signed in as a student and I open the "My Applications" page

  Scenario: Student views a receipt
    When I choose "View" next to a payment
    Then I see the payment receipt preview
    And it shows my name, the college, the payment reference and the amount

  Scenario: Student downloads a receipt
    When I choose "Download"
    Then a PDF file of the receipt is saved to my device

  Scenario: No payment has been made yet
    Given no payment exists for the application
    Then no payment or receipt controls are shown
