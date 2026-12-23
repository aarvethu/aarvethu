@flow:COLL-QUESTIONS-VIEW @role:college @ui-verified
Feature: View student questions
  As a college partner I want to see questions students asked so that I can answer them.

  Background:
    Given I am signed in as a college partner and I open the "Questions" tab of the college console

  Scenario: College sees questions
    Then I see the student questions with the student name, question text and when it was asked
    And each question has an "Open conversation" control

  Scenario: No questions yet
    Then I see "No student questions yet."

  Scenario: College opens a conversation
    When I choose "Open conversation"
    Then all messages for that question are shown
    And I can type and send my answer
