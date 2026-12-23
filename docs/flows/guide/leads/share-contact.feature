@flow:GUIDE-LEADS-SHARE @role:guide @ui-verified
Feature: Share contact details for a lead
  As a guide I want to share my contact with a student and reveal their phone so that we can talk.

  Background:
    Given I am signed in as a guide and I open the "Leads" tab of the guide console

  Scenario: Guide reveals the phone number
    Given I have acquired a lead
    When I choose "Reveal phone"
    Then I see "Phone revealed for" the student name
    And the student number is shown as "Contact: " with the number

  Scenario: Guide shares their contact
    When I choose "Share my contact"
    Then my contact is shared with the student
    And the student number is shown so I can follow up

  Scenario: Guide has not acquired the lead
    Given a lead is not yet acquired
    Then "Reveal phone" and "Share my contact" are not shown
    And the mobile number stays masked

  Scenario: Reveal fails
    Given the contact cannot be revealed
    Then I see an error message
    And the number stays hidden
