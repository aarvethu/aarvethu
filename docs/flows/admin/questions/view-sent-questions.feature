@flow:ADM-QUESTIONS-SENT @role:admin @ui-verified
Feature: View sent questions
  As a Super Admin I want to see the questions raised with colleges so that I can follow up on them.

  Background:
    Given I am signed in as a Super Admin and I open the "Questions" tab of the Admin console

  Scenario: Admin sees sent questions
    Then I see "Sent Questions"
    And each question shows the college and student who raised it

  Scenario: No questions yet
    Given no questions have been raised
    Then I see "No questions" and "Raised questions will appear here."

  Scenario: Questions cannot load
    Given the questions fail to load
    Then I see "Could not load questions."
