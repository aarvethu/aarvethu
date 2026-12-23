@flow:STU-GUIDES-REQUEST @role:student @ui-verified
Feature: Request guidance from a guide
  As a student I want to request free guidance for a college so that a guide can help me choose.

  Background:
    Given I am signed in as a student and I open the "Get Guidance" page

  Scenario: Student sends a request for a college
    When I type in "Search college, city or state…" and choose my college
    Then I see the guides for that college
    And I write my question under "Guidance request" or leave it as "General guidance"
    And I choose "Send request — free"
    Then I see "Sending…" while it sends
    And the request appears under "My requests" with the status "Waiting for a consultant"

  Scenario: Student has not chosen a college
    Then I see "Pick a college to request guidance."
    And "Send request — free" stays disabled

  Scenario: Student has not requested before
    Then under "My requests" I see "No guidance requests yet" and "Send a request above."

  Scenario: Sending fails
    Given the request cannot be sent
    Then I see the reason in a message
    And the request is not added to my list
