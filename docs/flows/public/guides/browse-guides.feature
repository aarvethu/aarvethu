@flow:PUB-GUIDES-BROWSE @role:public @ui-verified
Feature: Browse guides
  As a student I want to search for a college and see guides who can help with it so that I can choose whom to ask.

  Background:
    Given I am signed in as a student and I open the "Get Guidance" page

  Scenario: Student searches for a college
    When I type a college, city or state in "Search college, city or state…"
    Then matching colleges are suggested
    And choosing a college shows the guides available for that college

  Scenario: Student has not picked a college yet
    Then I see "Pick a college to request guidance."
    And "Send request — free" stays disabled

  Scenario: Student has no requests yet
    When I look at the "My requests" area
    Then I see "No guidance requests yet" with "Send a request above."

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the "Guides" page
    Then I see the public page with "Talk through your options."
    And the button "Ask a Guide" with "Free public enquiry · no account required"
    And I see the reassurance "A request costs nothing. There is no credit hold, no reveal charge and no payment — guidance is 100% free to students."
