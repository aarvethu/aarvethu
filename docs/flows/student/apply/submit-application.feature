@flow:STU-APPLY-SUBMIT @role:student @ui-verified
Feature: Submit an application and pay the application fee
  As a student I want to review my application, pay the application fee and submit it so that the college receives it.

  Background:
    Given I am signed in as a student and I have filled every step of my application

  Scenario: Student reviews and pays
    Then I see "Review & finish" with "Full name:", "Date of birth:", "College:", "Course:", "Contact:" and "Application fee:"
    When I confirm my details and my payment consent
    And I enter the demo payment details in "Card / UPI / Net Banking details (any value)"
    And I choose "Pay"
    Then I see "Processing…" and then "Application complete."
    And the payment success message shows "Payment successful (Demo)."

  Scenario: Payment fails
    Given the payment is declined
    Then I see "Payment failed (Demo). You can retry." or "Payment failed."
    And my application is not submitted
    And I can try the payment again

  Scenario: Draft was not saved
    Given the application draft could not be saved before submitting
    Then I see "Save the application draft before submitting."
    And nothing is paid

  Scenario: Student closes the page before finishing
    When I close the page without submitting
    Then the application stays as a draft
    And the college has not received it
