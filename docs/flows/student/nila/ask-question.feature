@flow:STU-NILA-ASK @role:student @ui-verified
Feature: Ask NILA a question
  As a student I want to ask NILA AI about admissions so that I get a quick answer that has been checked.

  Background:
    Given I am signed in as a student and I open the "NILA AI" page

  Scenario: Student asks a question
    When I choose a language
    And I type my question in "Your question"
    And I submit it
    Then I see my question and the answer
    And the answer shows "Verified answer" when it matches a verified source

  Scenario: Question needs a human
    Given my question is not covered by a verified answer
    When I submit it
    Then I see "Sent for review" and the question is listed under "Your pending questions"

  Scenario: Emergency question
    When my question is about an emergency
    Then I see "Emergency support" and "Emergency help — call now" with the emergency numbers

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the "NILA AI" page
    Then I am asked to sign in as a student
