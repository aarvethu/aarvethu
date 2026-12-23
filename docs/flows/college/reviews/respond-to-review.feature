@flow:COLL-REVIEWS-RESPOND @role:college @ui-verified
Feature: Respond to a review
  As a college partner I want to reply to a review so that students see the college side of the story.

  Background:
    Given I am signed in as a college partner and I open the "Reviews" tab of the college console

  Scenario: College replies to a review
    When I type my reply in "Respond to this review…"
    And I save my response
    Then the reply is saved
    And "College response:" shows my text under that review

  Scenario: College submits an empty reply
    When I save with nothing typed
    Then no response is saved
    And the review stays without a reply

  Scenario: Saving fails
    Given the response cannot be saved
    Then I see the reason in a message
    And my text stays in the box
