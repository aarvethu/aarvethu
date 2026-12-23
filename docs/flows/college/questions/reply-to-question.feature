@flow:COLL-QUESTIONS-REPLY @role:college @ui-verified
Feature: Answer a student question
  As a college partner I want to reply to a student question so that the student gets an answer.

  Background:
    Given I am signed in as a college partner and I open the "Questions" tab of the college console

  Scenario: College replies to a question
    When I choose "Open conversation" on a question
    And I type my reply and send it
    Then my reply appears in the conversation
    And the student sees it on their question

  Scenario: College sends an empty reply
    When I try to send with nothing typed
    Then the reply is not sent
    And no new message appears

  Scenario: Sending fails
    Given the reply cannot be sent
    Then I see the reason in a message
    And my text stays in the box
