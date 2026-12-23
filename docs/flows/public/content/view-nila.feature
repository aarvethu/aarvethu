@flow:PUB-PAGE-NILA @role:public @ui-verified
Feature: Read the NILA page
  As a student I want to ask NILA AI a question about admissions so that I get a verified or reviewed answer.

  Background:
    Given I am signed in as a student and I open the "NILA AI" page

  Scenario: Student asks a question
    When I type my question in the "Ask about admissions, fees, documents or scholarships" box
    And I choose a language
    And I submit the question
    Then I see the question and the answer
    And the answer is marked "Verified answer" or "Sent for review"

  Scenario: Emergency question
    Given I ask about an emergency
    When the answer is shown
    Then I see the "Emergency support" badge and "Emergency help — call now"
    And I see call buttons for the emergency numbers

  Scenario: Student reviews pending questions
    When I look at "Your pending questions"
    Then I see any questions still waiting for review
    And when none are waiting I see "No questions are waiting for review."

  Scenario: Visitor who is not signed in as a student
    Given I am signed out
    When I open the NILA page
    Then I am asked to sign in as a student before I can ask a question
