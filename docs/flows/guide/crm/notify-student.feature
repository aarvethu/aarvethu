@flow:GUIDE-CRM-NOTIFY @role:guide @ui-verified
Feature: Notify a student
  As a guide I want to notify a student about a payment handover so that they can continue their application.

  Background:
    Given I am signed in as a guide and I have opened one of my students

  Scenario: Guide notifies the student
    When I choose the notify action for payment handover
    Then I see "Student notified for payment handover."
    And the notice appears in the student timeline

  Scenario: Guide cannot pay for the student
    Then I see that "Only the student can pay."
    And no payment is started for the student

  Scenario: Notifying fails
    Given the student cannot be notified
    Then I see "Could not notify the student."
    And no timeline entry is added
