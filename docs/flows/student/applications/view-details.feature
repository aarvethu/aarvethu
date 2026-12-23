@flow:STU-APPS-DETAILS @role:student @ui-verified
Feature: View application details and talk to the college
  As a student I want to open one application and message the college so that I can follow up on my admission.

  Background:
    Given I am signed in as a student and I open the "My Applications" page

  Scenario: Student opens the details
    When I choose "View" on an application card
    Then the details of that application open with its college, course, status, timeline and messages

  Scenario: College asks for a change
    When the college has asked for a correction
    Then I see the notice "Changes requested."
    And I see how to answer the request

  Scenario: Student starts a conversation
    When I choose "Start a conversation"
    And I type my question and send it
    Then my message appears in the conversation thread
    And when no messages exist yet I see "Send a message to start a chat." or "No messages yet — ask a question."

  Scenario: Student reads payments and downloads letters
    Then under payments I see "View" and "Download" for each payment receipt
    And in "More actions" I can download my payment receipt or admission letter when available
